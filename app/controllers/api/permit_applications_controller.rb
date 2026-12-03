class Api::PermitApplicationsController < Api::ApplicationController
  before_action :set_permit_application,
                only: %i[
                  show
                  update
                  submit
                  upload_supporting_document
                  finalize_revision_requests
                  mark_as_viewed
                  acknowledge_published_electives
                  update_version
                  generate_missing_pdfs
                  download_supporting_documents_zip
                  update_revision_requests
                  update_submitter_note
                  create_permit_collaboration
                  remove_collaborator_collaborations
                  create_or_update_permit_block_status
                  retrigger_submission_webhook
                  download_application_json
                  destroy
                  restore
                  transition_status
                  mark_as_unviewed
                  update_submitter
                ]
  skip_after_action :verify_policy_scoped, only: [:index]

  def acknowledge_published_electives
    authorize @permit_application

    @permit_application.acknowledge_published_electives!(
      params[:customization_change_id]
    )
    render_success nil
  end

  def mark_as_viewed
    authorize @permit_application
    @permit_application.update_viewed_at
    render_success @permit_application,
                   nil,
                   { blueprint_opts: { view: :jurisdiction_review_extended } }
  end

  def mark_as_unviewed
    authorize @permit_application
    @permit_application.mark_as_unviewed
    render_success @permit_application,
                   nil,
                   { blueprint_opts: { view: :jurisdiction_review_inbox } }
  end

  def transition_status
    authorize @permit_application, :transition_status?

    target = params.require(:target_status)
    event = PermitApplicationStatus::STATUS_EVENT_MAP[target]

    unless event &&
             @permit_application.allowed_manual_transitions.include?(
               target.to_sym
             )
      return(
        render_error("permit_application.invalid_transition", { status: 422 })
      )
    end

    @permit_application.send(:"#{event}!")
    @permit_application.update!(inbox_sort_order: nil)
    render_success @permit_application,
                   "permit_application.transition_success",
                   {
                     blueprint: PermitApplicationBlueprint,
                     blueprint_opts: {
                       view: :jurisdiction_review_inbox
                     }
                   }
  rescue AASM::InvalidTransition
    render_error("permit_application.invalid_transition", { status: 422 })
  end

  def reorder
    authorize PermitApplication, :reorder?

    scope =
      PermitApplication.joins(:permit_project).where(
        permit_projects: {
          jurisdiction_id: current_user.jurisdiction_ids
        }
      )
    scope = scope.for_sandbox(current_sandbox) unless current_user.super_admin?

    items = params.require(:items)
    items.each do |item|
      application = scope.find(item[:id])
      application.update!(inbox_sort_order: item[:inbox_sort_order])
    end

    render_success nil
  end

  def show
    authorize @permit_application
    render_success @permit_application,
                   nil,
                   {
                     blueprint: PermitApplicationBlueprint,
                     blueprint_opts: {
                       view: show_blueprint_view_for(current_user),
                       current_user: current_user
                     }
                   }
  end

  def update
    authorize @permit_application

    # always reset the submission section keys until actual submission
    submission_section =
      permit_application_params.dig(
        "submission_data",
        "data",
        "section-completion-key"
      )
    submission_section&.each { |key, value| submission_section[key] = nil }

    if @permit_application.draft? &&
         @permit_application.update_with_submission_data_merge(
           permit_application_params: permit_application_params,
           current_user: current_user
         )
      if !Rails.env.development? || ENV["RUN_COMPLIANCE_ON_SAVE"] == "true"
        AutomatedCompliance::AutopopulateJob.perform_async(
          @permit_application.id
        )
      end
      render_success @permit_application,
                     ("permit_application.save_draft_success"),
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :extended,
                         current_user: current_user
                       }
                     }
    elsif @permit_application.submitted? &&
          @permit_application.update(submitted_permit_application_params)
      render_success @permit_application,
                     ("permit_application.save_success"),
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: show_blueprint_view_for(current_user),
                         current_user: current_user
                       }
                     }
    else
      render_error "permit_application.update_error",
                   message_opts: {
                     error_message:
                       @permit_application.errors.full_messages.join(", ")
                   }
    end
  end

  def update_revision_requests
    authorize @permit_application
    version = @permit_application.latest_submission_version
    if @permit_application.submitted? && version &&
         persist_revision_package(version)
      render_success @permit_application,
                     ("permit_application.save_success"),
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :jurisdiction_review_extended
                       }
                     }
    else
      render_error "permit_application.update_error",
                   message_opts: {
                     error_message:
                       @permit_application.errors.full_messages.join(", ")
                   }
    end
  end

  def update_version
    authorize @permit_application

    if TemplateVersioningService.update_draft_permit_with_new_template_version(
         @permit_application
       )
      render_success @permit_application,
                     ("permit_application.update_version_succes"),
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :extended,
                         current_user: current_user
                       }
                     }
    else
      render_error "permit_application.update_error",
                   message_opts: {
                     error_message:
                       @permit_application.errors.full_messages.join(", ")
                   }
    end
  end

  def upload_supporting_document
    if fulfillment_upload?
      authorize @permit_application, :upload_revision_fulfillment?
      unless fulfillment_documents_scoped_to_request?
        return(
          render_error "permit_application.update_error",
                       message_opts: {
                         error_message: ""
                       }
        )
      end
    else
      authorize @permit_application
      unless supporting_documents_within_block_grant?
        raise Pundit::NotAuthorizedError
      end
    end
    begin
      success = @permit_application.update(supporting_document_params)
      if success && fulfillment_upload?
        render_success @permit_application,
                       nil,
                       {
                         blueprint: PermitApplicationBlueprint,
                         blueprint_opts: {
                           view: :extended,
                           current_user: current_user
                         }
                       }
      elsif success
        regex_pattern =
          "(#{supporting_document_params["supporting_documents_attributes"].map { |spd| spd.dig("file", "id") }.compact.join("|")})$"
        render_success @permit_application.supporting_documents.file_ids_with_regex(
                         regex_pattern
                       ),
                       nil,
                       {
                         blueprint: SupportingDocumentBlueprint,
                         blueprint_opts: {
                           view: :form_io_details
                         }
                       }
      else
        render_error "permit_application.update_error",
                     message_opts: {
                       error_message:
                         @permit_application.errors.full_messages.join(", ")
                     }
      end
    rescue Shrine::FileNotFound
      render_error "permit_application.file_not_found_error"
    end
  end

  def update_submitter
    authorize @permit_application
    membership_id = params.dig(:permit_application, :submitter_membership_id)
    if membership_id.blank?
      @permit_application.submitter_membership = nil
      saved = @permit_application.save
    else
      membership =
        @permit_application.permit_project&.project_memberships&.find_by(
          id: membership_id
        )
      if membership&.active?
        @permit_application.submitter_membership = membership
        saved = @permit_application.save
      else
        @permit_application.errors.add(:submitter, :inactive_member)
        saved = false
      end
    end

    if saved
      render_success @permit_application,
                     nil,
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :summary
                       }
                     }
    else
      render_error "permit_application.update_submitter_error",
                   {
                     status: :unprocessable_content,
                     message_opts: {
                       error_message:
                         @permit_application.errors.full_messages.join(", ")
                     }
                   }
    end
  end

  def update_submitter_note
    authorize @permit_application
    if persist_submitter_note
      render_success @permit_application,
                     nil,
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :extended,
                         current_user: current_user
                       }
                     }
    else
      render_error "permit_application.update_error",
                   message_opts: {
                     error_message: ""
                   }
    end
  end

  def submit
    authorize @permit_application
    unless persist_submitter_note
      return(
        render_error "permit_application.update_error",
                     message_opts: {
                       error_message: ""
                     }
      )
    end

    if !@permit_application.using_current_template_version
      render_error "permit_application.outdated_error", message_opts: {} and
        return
    end

    pending_checks = nil
    submitted =
      @permit_application.with_lock do
        saved = @permit_application.update(permit_application_params)
        if saved
          checks = @permit_application.digital_seal_checks
          if checks[:pending_count].positive?
            # Commit the saved draft, but do not create a version or send notifications.
            pending_checks = checks
            false
          else
            @permit_application.submit!(current_user)
          end
        end
      end

    if pending_checks
      AutomatedCompliance::DigitalSealValidatorJob.perform_async(
        @permit_application.id
      )
      return(
        render_error(
          "permit_application.digital_seal_checks_pending",
          status: 422,
          meta: {
            digital_seal_checks: pending_checks
          }
        )
      )
    end

    if submitted
      render_success @permit_application,
                     nil,
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :extended,
                         current_user: current_user
                       }
                     }
    else
      render_error "permit_application.submit_error",
                   message_opts: {
                     error_message:
                       @permit_application.errors.full_messages.join(", ")
                   }
    end
  rescue AASM::InvalidTransition
    render_error "permit_application.submit_state_error", message_opts: {}
  end

  def create_permit_collaboration
    begin
      @permit_collaboration =
        PermitCollaboration::CollaborationManagementService.new(
          @permit_application
        ).assign_collaborator!(
          authorize_collaboration: ->(permit_collaboration) do
            authorize permit_collaboration,
                      policy_class: PermitApplicationPolicy
          end,
          collaborator_id: permit_collaboration_params[:collaborator_id],
          collaborator_type: permit_collaboration_params[:collaborator_type],
          assigned_requirement_block_id:
            permit_collaboration_params[:assigned_requirement_block_id]
        )

      render_success @permit_collaboration,
                     "permit_application.assign_collaborator_success",
                     {
                       blueprint: PermitCollaborationBlueprint,
                       blueprint_opts: {
                         view: :base,
                         current_user: current_user
                       }
                     }
    rescue PermitCollaborationError => e
      render_error "permit_application.assign_collaborator_error",
                   message_opts: {
                     error_message: e.message
                   }
    end
  end

  def generate_missing_pdfs
    authorize @permit_application

    ZipfileJob.perform_async(@permit_application.id)

    render json: {
             data: {
               report_generation_issues:
                 @permit_application.report_generation_issues
             }
           }
  end

  def download_supporting_documents_zip
    authorize @permit_application

    document_ids = zip_document_ids
    request_id = SecureRandom.uuid

    SupportingDocumentsZipDownloadJob.perform_async(
      @permit_application.id,
      document_ids,
      request_id,
      current_user.id
    )

    render json: { data: { request_id: request_id } }, status: :accepted
  end

  def finalize_revision_requests
    authorize @permit_application
    if @permit_application.finalize_revision_requests!
      render_success @permit_application,
                     "permit_application.revision_request_finalize_success",
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :extended,
                         current_user: current_user
                       }
                     }
    else
      render_error "permit_application.revision_request_finalize_error"
    end
  rescue AASM::InvalidTransition
    render_error "permit_application.revision_request_finalize_error",
                 { status: 422 }
  end

  def remove_collaborator_collaborations
    authorize @permit_application

    collaborations_to_remove =
      @permit_application.permit_collaborations.where(
        collaborator_id: params.require(:collaborator_id),
        collaborator_type: params.require(:collaborator_type)
      )

    if collaborations_to_remove.discard_all
      render_success nil,
                     "permit_application.remove_collaborator_collaborations_success",
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :extended
                       }
                     }
    else
      render_error "permit_application.remove_collaborator_collaborations_error"
    end
  end

  def create_or_update_permit_block_status
    @permit_block_status =
      @permit_application.permit_block_statuses.find_or_initialize_by(
        requirement_block_id: params.require(:requirement_block_id),
        collaboration_type: block_status_collaboration_type
      )

    authorize @permit_block_status, policy_class: PermitApplicationPolicy

    @permit_block_status.set_by_user = current_user

    @permit_block_status.with_lock do
      if @permit_block_status.update(status: params.require(:status))
        render_success @permit_block_status,
                       "permit_application.create_or_update_permit_block_status_success",
                       { blueprint: PermitBlockStatusBlueprint }
      else
        render_error "permit_application.create_or_update_permit_block_status_error",
                     message_opts: {
                       error_message:
                         @permit_block_status.errors.full_messages.join(", ")
                     }
      end
    end
  end

  def download_application_metrics_csv
    authorize :permit_application, :download_application_metrics_csv?

    csv_data = PermitApplicationExportService.new.application_metrics_csv
    send_data csv_data, type: "text/csv"
  end

  def download_application_json
    authorize @permit_application, :download_application_json?

    json_data =
      PermitApplicationBlueprint.render_as_json(
        @permit_application,
        view: :external_api
      )

    send_data JSON.pretty_generate(json_data),
              filename:
                PermitApplicationGeneratedFileNamer.new(
                  @permit_application
                ).permit_application_json,
              type: "application/json"
  end

  def retrigger_submission_webhook
    authorize @permit_application, :retrigger_submission_webhook?

    @permit_application.send_submitted_webhook

    render_success nil, "permit_application.retrigger_webhook_success", {}
  rescue StandardError => e
    Rails.logger.error "Error retriggering submission webhook: #{e.message}"
    render_error "permit_application.retrigger_webhook_error", {}, e
  end

  def destroy
    authorize @permit_application
    if @permit_application.discarded? || @permit_application.discard
      render_success(
        @permit_application,
        "permit_application.destroy_success",
        {
          blueprint: PermitApplicationBlueprint,
          blueprint_opts: {
            view: :extended,
            current_user: current_user
          }
        }
      )
    else
      render_error "permit_application.destroy_error"
    end
  end

  def restore
    authorize @permit_application
    if !@permit_application.discarded? || @permit_application.undiscard
      render_success(
        @permit_application,
        "permit_application.restore_success",
        {
          blueprint: PermitApplicationBlueprint,
          blueprint_opts: {
            view: :extended,
            current_user: current_user
          }
        }
      )
    else
      render_error "permit_application.restore_error"
    end
  end

  private

  # The edit screen writes the submission status. The review screen writes the
  # review status. A missing side follows who is calling.
  def block_status_collaboration_type
    requested = params[:collaboration_type].to_s
    return requested if %w[submission review].include?(requested)

    if current_user.review_staff? && @permit_application.submitted?
      "review"
    else
      "submission"
    end
  end

  def show_blueprint_view_for(user)
    if params[:review] && user.review_staff?
      :jurisdiction_review_extended
    else
      :extended
    end
  end

  def set_permit_application
    relation =
      if current_user.super_admin?
        PermitApplication.all
      else
        PermitApplication.for_sandbox(current_sandbox)
      end
    # Discard hides archived drafts from the default scope. Restore still
    # needs to find the one the member just archived.
    relation = relation.with_discarded if action_name == "restore"
    @permit_application = relation.find(params[:id])
  end

  def permit_application_params # params for submitters
    params.require(:permit_application).permit(
      :template_version_id,
      :jurisdiction_id,
      :full_address,
      :nickname,
      :pin,
      :pid,
      :permit_project_id,
      :step_code_stage,
      submission_data: {
      }
    )
  end

  def permit_collaboration_params
    params.require(:permit_collaboration).permit(
      :collaborator_id,
      :collaborator_type,
      :assigned_requirement_block_id
    )
  end

  def persist_submitter_note
    unless params[:permit_application].respond_to?(:key?) &&
             params[:permit_application].key?(:submitter_note)
      return true
    end
    return false unless @permit_application.revisions_requested?

    version = @permit_application.latest_submission_version
    return false unless version

    Note.upsert_revision_message!(
      submission_version: version,
      kind: :submitter_message,
      body: params.dig(:permit_application, :submitter_note),
      user: current_user
    )
    true
  end

  def persist_revision_package(version)
    attrs = revision_request_params
    has_jurisdiction_note = attrs.key?(:jurisdiction_note)
    jurisdiction_note = attrs.delete(:jurisdiction_note)
    return unless version.update(attrs)

    if has_jurisdiction_note
      Note.upsert_revision_message!(
        submission_version: version,
        kind: :jurisdiction_message,
        body: jurisdiction_note,
        user: current_user
      )
    end
    version
  end

  def supporting_documents_within_block_grant?
    @permit_application.supporting_documents_within_block_grant?(
      current_user,
      supporting_documents_attributes
    )
  end

  # :all and review staff keep the requested ids. A block grant zips only
  # the files on those blocks.
  def zip_document_ids
    requested = Array(params[:supporting_document_ids]).presence
    permissions =
      @permit_application.submission_requirement_block_edit_permissions(
        user_id: current_user.id
      )
    return requested unless permissions.is_a?(Array)

    allowed_documents =
      @permit_application.supporting_documents_for_submitter_based_on_user_permissions(
        @permit_application.supporting_documents,
        user: current_user
      )
    allowed = allowed_documents == false ? [] : allowed_documents.map(&:id)
    if requested && (requested.map(&:to_s) - allowed.map(&:to_s)).any?
      raise Pundit::NotAuthorizedError
    end

    # An empty list would make the zipper include every file.
    ids = requested || allowed
    raise Pundit::NotAuthorizedError if Array(ids).empty?

    ids
  end

  def supporting_document_params
    permitted =
      (fulfillment_upload? ? %i[id _destroy revision_request_id] : %i[data_key])
    params.require(:permit_application).permit(
      supporting_documents_attributes: [
        *permitted,
        file: [
          :id,
          :storage,
          metadata: %i[filename size mime_type content_disposition]
        ]
      ]
    )
  end

  def fulfillment_upload?
    supporting_documents_attributes.any? do |attrs|
      attrs[:revision_request_id].present? ||
        attrs["revision_request_id"].present?
    end
  end

  def fulfillment_documents_scoped_to_request?
    request = fulfillment_revision_request
    return false unless request.is_a?(SupportingDocumentRevisionRequest)
    unless request.submission_version_id ==
             @permit_application.latest_submission_version&.id
      return false
    end

    supporting_documents_attributes.all? do |attrs|
      request_id = attrs[:revision_request_id] || attrs["revision_request_id"]
      document_id = attrs[:id] || attrs["id"]
      request_id.to_s == request.id.to_s &&
        (
          document_id.blank? ||
            request.supporting_documents.exists?(id: document_id)
        )
    end
  end

  def fulfillment_revision_request
    request_id =
      supporting_documents_attributes
        .filter_map do |attrs|
          attrs[:revision_request_id] || attrs["revision_request_id"]
        end
        .first
    return if request_id.blank?

    @permit_application.latest_submission_version&.revision_requests&.find_by(
      id: request_id
    )
  end

  def supporting_documents_attributes
    Array(params.dig(:permit_application, :supporting_documents_attributes))
  end

  def submitted_permit_application_params # params for submitters
    params.require(:permit_application).permit(:reference_number)
  end

  def revision_request_params # params for submitters
    params.require(:submission_version).permit(
      :jurisdiction_note,
      revision_requests_attributes: [
        :id,
        :user_id,
        :_destroy,
        :type,
        :title,
        :reason_code,
        :comment,
        requirement_json: {
        },
        submission_data: {
        },
        revision_reference_documents_attributes: [
          :id,
          :_destroy,
          file: [:id, :storage, metadata: %i[size filename mime_type]]
        ]
      ]
    )
  end
end
