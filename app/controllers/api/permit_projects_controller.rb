class Api::PermitProjectsController < Api::ApplicationController
  include Api::Concerns::Search::PermitProjects
  include Api::Concerns::Search::ProjectPermitApplications

  before_action :set_permit_project,
                only: %i[
                  show
                  update
                  pin
                  unpin
                  search_permit_applications
                  create_permit_applications
                  mark_as_viewed
                  mark_as_unviewed
                  transition_state
                  assign_project_review_collaborator
                  unassign_project_review_collaborator
                ]
  before_action :set_pinned_projects, only: %i[pinned]

  skip_after_action :verify_authorized, only: %i[pinned]

  def index
    perform_permit_project_search
    compute_project_ids_with_outdated_drafts(@permit_projects)
    compute_active_project_meeting_ids_by_project_id(@permit_projects)

    render_success @permit_projects,
                   nil,
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts: blueprint_options(view: :base),
                     meta: @meta
                   }
  end

  # TODO: This endpoint serves two UI surfaces through one route: the submitter
  # view (`/projects/:id/overview`) and the reviewer inbox view
  # (`/jurisdictions/:jid/submission-inbox/projects/:id/overview`). We currently
  # infer which blueprint to use from the caller's relationship to the project,
  # which is a code smell — the URL already knows the intent.
  #
  # The joyful shape is a namespaced inbox API, e.g.
  #   namespace :submission_inbox do
  #     resources :permit_projects, only: [:show] do
  #       member { patch :mark_as_viewed; patch :transition_state; ... }
  #     end
  #   end
  # with its own controller, policy, and blueprint (each `recent_permit_applications`
  # field then has one unambiguous meaning per endpoint, and Scenario D — a
  # review_manager who also owns a project — resolves automatically).
  #
  # Holding off because the same split should likely apply to other resources,
  # notably PermitApplication#show, which has a deeper nest of authorization
  # and view variants. Worth doing as a dedicated refactor rather than piecemeal.
  def show
    authorize @permit_project
    # REVIEW STAFF PROJECT MEMBER TODO: a membership selects :extended before
    # the inbox view. Review staff are not project members. A review
    # assignment is not a membership, so an assigned reviewer keeps the inbox
    # view. If staff can be members, the inbox view has to win, or the URL
    # has to name which view. See ProjectMembershipPolicy#show_invitation?.
    view =
      if project_access.view_project?
        :extended
      elsif current_user.review_staff?
        :inbox_extended
      else
        :extended
      end
    render_success @permit_project,
                   nil,
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts: blueprint_options(view: view)
                   }
  end

  def mark_as_viewed
    authorize @permit_project
    @permit_project.update_viewed_at
    render_success @permit_project,
                   nil,
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts: blueprint_options(view: :base)
                   }
  end

  def mark_as_unviewed
    authorize @permit_project
    @permit_project.mark_as_unviewed
    render_success @permit_project,
                   nil,
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts: blueprint_options(view: :base)
                   }
  end

  def transition_state
    authorize @permit_project, :transition_state?

    target = params.require(:target_state)
    event = PermitProjectState::STATE_EVENT_MAP[target]

    unless event &&
             @permit_project.allowed_manual_transitions.include?(target.to_sym)
      return render_error("permit_project.invalid_transition", { status: 422 })
    end

    @permit_project.send(:"#{event}!")
    @permit_project.update!(inbox_sort_order: nil)
    render_success @permit_project,
                   "permit_project.transition_success",
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts: blueprint_options(view: :base)
                   }
  rescue AASM::InvalidTransition
    render_error("permit_project.invalid_transition", { status: 422 })
  end

  def assign_project_review_collaborator
    authorize @permit_project

    collaborator_id = params.require(:collaborator_id)
    @permit_project.assign_project_review_collaborator!(collaborator_id)
    render_success @permit_project.reload,
                   "permit_project.assign_project_review_collaborator_success",
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts:
                       blueprint_options(view: :jurisdiction_review_inbox)
                   }
  rescue => e
    render_error(
      "permit_project.assign_project_review_collaborator_error",
      { status: 422, log_args: { errors: e.message } }
    )
  end

  def unassign_project_review_collaborator
    authorize @permit_project
    collaborator_id = params.require(:collaborator_id)
    @permit_project.unassign_project_review_collaborator!(collaborator_id)
    render_success @permit_project.reload,
                   "permit_project.unassign_project_review_collaborator_success",
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts:
                       blueprint_options(view: :jurisdiction_review_inbox)
                   }
  end

  def update
    authorize @permit_project
    if @permit_project.update(permit_project_params)
      render_success @permit_project,
                     "permit_project.update_success",
                     {
                       blueprint: PermitProjectBlueprint,
                       blueprint_opts: blueprint_options(view: :extended)
                     }
    else
      render_error(
        "permit_project.update_error",
        {
          status: :unprocessable_entity,
          log_args: {
            errors: @permit_project.errors.full_messages,
            params: permit_project_params.to_h
          }
        }
      )
    end
  end

  def create
    @permit_project = PermitProject.new(permit_project_params)
    @permit_project.owner = current_user
    @permit_project.sandbox = current_sandbox
    assign_creator_contact!
    authorize @permit_project

    return if creator_contact_invalid?

    if @permit_project.save
      render_success @permit_project,
                     "permit_project.create_success", # Add this translation key
                     {
                       blueprint: PermitProjectBlueprint,
                       status: :created,
                       blueprint_opts: blueprint_options(view: :extended)
                     }
    else
      render_error(
        "permit_project.create_error",
        {
          status: :unprocessable_entity,
          log_args: {
            errors: @permit_project.errors.full_messages,
            params: permit_project_params.to_h
          }
        }
      )
    end
  end

  def pinned
    render_success @pinned_projects,
                   nil,
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts: blueprint_options(view: :base)
                   }
  end

  def pin
    authorize @permit_project, :pin?
    current_user.pinned_projects.create(permit_project: @permit_project)
    set_pinned_projects
    render_success @pinned_projects,
                   "permit_project.pin_success",
                   {
                     blueprint: PermitProjectBlueprint,
                     blueprint_opts: blueprint_options(view: :base)
                   }
  end

  def unpin
    authorize @permit_project, :unpin?
    pinned_project =
      current_user.pinned_projects.find_by(permit_project: @permit_project)
    if pinned_project
      pinned_project.destroy
      set_pinned_projects
      render_success @pinned_projects,
                     "permit_project.unpin_success",
                     {
                       blueprint: PermitProjectBlueprint,
                       blueprint_opts: blueprint_options(view: :base)
                     }
    else
      render_error("permit_project.unpin_error", { status: :not_found })
    end
  end

  def search_permit_applications
    authorize @permit_project
    perform_permit_application_search
    # Results are already authorized by the policy_scope in the search concern
    authorized_results = @permit_application_search.to_a
    render_success authorized_results,
                   nil,
                   {
                     meta: page_meta(@permit_application_search),
                     blueprint: PermitApplicationBlueprint,
                     blueprint_opts: {
                       view:
                         PermitProjectBlueprint.application_row_view(
                           project_access: project_access,
                           current_user: current_user
                         ),
                       current_user: current_user,
                       project_access: project_access
                     }
                   }
  end

  # Bulk create permit applications for a project.
  # Sandbox comes from the parent project, not the request, so all PAs in a
  # project stay in the same sandbox.
  # Expected params:
  #   note?: string
  #   permit_applications: [{ template_version_id, jurisdiction_id?, sandbox_id? }]
  def create_permit_applications
    authorize @permit_project

    created = []
    errors = []
    note_body = params.permit(:note)[:note]

    permit_applications_params.each do |pa_params|
      permit_application =
        PermitApplication.new(
          permit_project: @permit_project,
          template_version_id: pa_params[:template_version_id],
          jurisdiction_id: pa_params[:jurisdiction_id]
        )
      permit_application.assign_creation_actors(current_user)

      authorize permit_application, :create?

      if permit_application.save
        attach_creation_note(permit_application, note_body)
        if !Rails.env.development? || ENV["RUN_COMPLIANCE_ON_SAVE"] == "true"
          AutomatedCompliance::AutopopulateJob.perform_async(
            permit_application.id
          )
        end
        created << permit_application
      else
        errors << permit_application.errors.full_messages
      end
    end

    if errors.empty?
      if created.first&.created_by_type == "Jurisdiction"
        NotificationService.publish_applications_added_event(
          @permit_project,
          created,
          note_body
        )
      end

      render_success created,
                     "permit_application.bulk_create_success",
                     {
                       blueprint: PermitApplicationBlueprint,
                       blueprint_opts: {
                         view: :project_base,
                         current_user: current_user,
                         project_access: project_access
                       }
                     }
    else
      loggable_params = {
        project_id: @permit_project.id,
        current_sandbox_id: current_sandbox&.id,
        permit_applications:
          permit_applications_params.map do |pa_params|
            pa_params.slice(
              :template_version_id,
              :jurisdiction_id,
              :permit_project_id
            ).to_h
          end
      }
      render_error(
        "permit_application.bulk_create_error",
        {
          message_opts: {
            error_message: errors.flatten.uniq.join(", ")
          },
          log_args: {
            errors: errors.flatten,
            params: loggable_params
          }
        },
        nil
      )
    end
  end

  def reorder
    authorize PermitProject, :reorder?

    scope = PermitProject.where(jurisdiction_id: current_user.jurisdiction_ids)
    scope = scope.for_sandbox(current_sandbox) unless current_user.super_admin?

    items = params.require(:items)
    items.each do |item|
      project = scope.find(item[:id])
      project.update!(inbox_sort_order: item[:inbox_sort_order])
    end

    render_success nil
  end

  def jurisdiction_options
    authorize PermitProject
    # Use policy_scope as the single source of truth for accessible projects
    jurisdicion_ids = policy_scope(PermitProject).select(:jurisdiction_id)
    jurisdictions = Jurisdiction.where(id: jurisdicion_ids).distinct
    options = jurisdictions.map { |j| { label: j.qualified_name, value: j.id } }
    render_success options, nil, { blueprint: OptionBlueprint }
  end

  private

  def set_pinned_projects
    @pinned_projects =
      apply_search_authorization(
        current_user.pinned_permit_projects.includes(:jurisdiction).reload
      )
    compute_active_project_meeting_ids_by_project_id(@pinned_projects)
  end

  def compute_project_ids_with_outdated_drafts(projects)
    project_ids = projects.map(&:id)
    outdated_draft_permit_applications =
      PermitApplication
        .where(
          permit_project_id: project_ids,
          status: PermitApplication.draft_statuses
        )
        .where.not(template_version_id: TemplateVersion.cached_published_ids)

    @project_ids_with_outdated_drafts =
      outdated_draft_permit_applications.pluck(:permit_project_id).to_set
  end

  def compute_active_project_meeting_ids_by_project_id(projects)
    project_ids = projects.map(&:id)
    @active_project_meeting_ids_by_project_id = {}
    return if project_ids.empty?

    relation =
      policy_scope(ProjectMeeting).where(permit_project_id: project_ids).active

    rows = relation.pluck(:permit_project_id, :id)
    @active_project_meeting_ids_by_project_id =
      rows.each_with_object({}) do |(project_id, meeting_id), hash|
        hash[project_id] ||= meeting_id
      end
  end

  def blueprint_options(view: :default)
    {
      view: view,
      current_user: current_user,
      viewer: current_user,
      pinned_project_ids: current_user.pinned_permit_project_ids,
      project_ids_with_outdated_drafts: @project_ids_with_outdated_drafts,
      active_project_meeting_ids_by_project_id:
        @active_project_meeting_ids_by_project_id,
      notes_scope: policy_scope(Note),
      project_access: @permit_project&.persisted? ? project_access : nil
    }
  end

  def project_access
    @project_access ||= pundit_user.access.on(@permit_project)
  end

  def set_permit_project
    scope = PermitProject.includes(:jurisdiction)
    scope = scope.for_sandbox(current_sandbox) unless current_user.super_admin?
    @permit_project = scope.find(params[:id])
    compute_project_ids_with_outdated_drafts([@permit_project])
    compute_active_project_meeting_ids_by_project_id([@permit_project])
  end

  def attach_creation_note(permit_application, note_body)
    return unless permit_application.created_by_type == "Jurisdiction"

    Note.create_creation_message!(
      permit_application: permit_application,
      body: note_body,
      user: current_user
    )
  end

  def permit_applications_params
    params
      .require(:permit_applications)
      .map do |pa_params|
        pa_params.permit(
          :template_version_id,
          :jurisdiction_id,
          :full_address,
          :nickname,
          :pin,
          :pid,
          :permit_project_id,
          submission_data: {
          }
        )
      end
  end

  def assign_creator_contact!
    contact =
      params.fetch(:permit_project, {}).permit(
        :project_contact_email,
        :project_contact_phone,
        :use_profile_contact
      )
    @permit_project.project_contact_email = contact[:project_contact_email]
    @permit_project.project_contact_phone = contact[:project_contact_phone]
    @permit_project.use_profile_contact =
      ActiveModel::Type::Boolean.new.cast(contact[:use_profile_contact])
  end

  # The server stores what was submitted. A blank field is not filled from the account.
  # use_profile_contact keeps a reference to the account instead of a copy.
  def creator_contact_invalid?
    if @permit_project.use_profile_contact
      if current_user.email.present? || current_user.phone_number.present?
        return false
      end

      render_error(
        "permit_project.creator_contact_required",
        { status: :unprocessable_entity }
      )
      return true
    end

    email = @permit_project.project_contact_email
    phone = @permit_project.project_contact_phone
    if email.blank? && phone.blank?
      render_error(
        "permit_project.creator_contact_required",
        { status: :unprocessable_entity }
      )
      return true
    end

    probe =
      ProjectMembership.new(
        project_contact_email: email,
        project_contact_phone: phone
      )
    probe.validate
    messages =
      probe.errors.full_messages_for(:project_contact_email) +
        probe.errors.full_messages_for(:project_contact_phone)
    return false if messages.empty?

    render_error(
      "permit_project.creator_contact_invalid",
      {
        status: :unprocessable_entity,
        message_opts: {
          error_message: messages.join(", ")
        }
      }
    )
    true
  end

  def permit_project_params
    params.require(:permit_project).permit(
      :title,
      :full_address,
      :pid,
      :pin,
      :latitude,
      :longitude,
      :jurisdiction_id,
      project_documents_attributes: [
        :id,
        :permit_project_id,
        :_destroy,
        file: [:id, :storage, metadata: %i[size filename mime_type]]
      ]
    )
  end

  # Private method perform_permit_project_search is now removed as it's in the concern.

  # Define other actions like show, create, update, destroy as needed
end
