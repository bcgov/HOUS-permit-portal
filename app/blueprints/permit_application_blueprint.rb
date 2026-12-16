class PermitApplicationBlueprint < Blueprinter::Base
  # A project member who cannot open the application (Limited) still sees it
  # in the project list. No files, PDFs, or submission versions.
  view :summary do
    identifier :id
    fields :nickname,
           :status,
           :number,
           :created_at,
           :updated_at,
           :viewed_at,
           :full_address,
           :pid,
           :pin,
           :reference_number,
           :submitted_at,
           :resubmitted_at,
           :revisions_requested_at,
           :issued_at,
           :template_nickname,
           :discarded_at,
           :days_in_queue,
           :step_code_stage

    association :sandbox, blueprint: SandboxBlueprint

    field :tags do |pa, _options|
      pa.template_tag_list
    end
    association :submitter, blueprint: UserBlueprint, view: :minimal

    field :can_archive_draft do |pa, options|
      options[:project_access]&.archive_draft?(pa) || false
    end

    # Project-wide view is Full or Expanded. A grant opens this one application.
    field :can_open do |pa, options|
      user = options[:current_user]
      next false unless user
      next true if options[:project_access]&.view_application?

      pa.block_granted_to?(user) || pa.application_granted_to?(user)
    end

    field :created_by do |pa, _options|
      creator = pa.created_by
      next unless creator

      if creator.is_a?(User)
        { id: creator.id, type: "User", name: creator.name, role: creator.role }
      else
        { id: creator.id, type: "Jurisdiction", name: creator.qualified_name }
      end
    end

    field :using_current_template_version do |pa, _options|
      pa.using_current_template_version
    end

    field :project_id do |pa, _options|
      pa.permit_project&.id
    end

    field :project_number do |pa, _options|
      pa.permit_project&.number
    end

    field :inbox_sort_order, default: nil
    field :allowed_manual_transitions, default: []
  end

  view :submission_package do
    fields :zipfile_size,
           :zipfile_name,
           :missing_pdfs,
           :report_generation_issues

    field :zipfile_url do |pa, options|
      if options[:full_package] || options[:project_access]&.view_application?
        next pa.zipfile_url
      end

      user = options[:current_user]
      next unless user

      case pa.submission_requirement_block_edit_permissions(user_id: user.id)
      when :all
        pa.zipfile_url
      when nil
        if user.super_admin? || user.review_staff_of?(pa.jurisdiction_id)
          pa.zipfile_url
        end
      end
    end
  end

  view :base do
    include_view :summary
    include_view :submission_package

    association :submission_versions,
                blueprint: SubmissionVersionBlueprint,
                view: :base
  end

  view :project_base do
    include_view :base

    field :can_archive_draft do |pa, options|
      options[:project_access]&.archive_draft?(pa) || false
    end

    association :permit_collaborations,
                blueprint: PermitCollaborationBlueprint,
                view: :base do |pa, options|
      if options[:current_user]&.review_staff?
        pa.permit_collaborations(options[:current_user])
      else
        []
      end
    end
  end

  view :jurisdiction_review_inbox do
    include_view :base
    field :zipfile_url

    association :supporting_documents, blueprint: SupportingDocumentBlueprint
    association :permit_collaborations,
                blueprint: PermitCollaborationBlueprint,
                view: :base do |pa, _options|
      pa.permit_collaborations
    end
    association :submitter, blueprint: UserBlueprint, view: :minimal
  end

  view :compliance_update do
    identifier :id

    field :formatted_compliance_data do |pa, options|
      pa.formatted_compliance_data(
        permissions: compliance_permissions(pa, options)
      )
    end

    field :digital_seal_checks do |pa, options|
      pa.digital_seal_checks(permissions: compliance_permissions(pa, options))
    end
  end

  view :extended do
    include_view :base
    include_view :compliance_update
    fields :form_customizations,
           :unseen_elective_field_ids,
           :unseen_customization_change_id

    association :submitter, blueprint: UserBlueprint, view: :minimal

    field :is_fully_loaded do |_pa, _options|
      true
    end

    # The application contact who has not shared a project email or phone.
    field :submitter_needs_shared_contact do |pa, options|
      membership = pa.submitter_membership
      user = options[:current_user]
      membership.present? && user.present? && membership.user_id == user.id &&
        !membership.project_contact_provided?
    end

    # Project permissions plus any grant for this application.
    field :current_user_access do |pa, options|
      ProjectAccess.new(
        options[:current_user],
        pa.permit_project&.sandbox,
        pa.permit_project
      ).to_h(application: pa)
    end

    field :form_json do |pa, options|
      pa.form_json(current_user: options[:current_user])
    end

    field :submission_data do |pa, options|
      pa.formatted_submission_data(current_user: options[:current_user])
    end

    association :template_version, blueprint: TemplateVersionBlueprint
    association :published_template_version, blueprint: TemplateVersionBlueprint

    field :explainer_published do |pa, _options|
      pa.requirement_template&.explainer&.published? || false
    end

    field :template_version_disabled_by_jurisdiction do |pa, _options|
      pa.template_version_disabled_by_jurisdiction?
    end

    field :requires_project_meeting do |pa, _options|
      pa.requires_project_meeting?
    end

    field :has_active_project_meeting do |pa, _options|
      pa.permit_project&.has_active_project_meeting || false
    end

    field :active_project_meeting_id do |pa, _options|
      pa.permit_project&.active_project_meeting&.id
    end

    association :supporting_documents,
                blueprint: SupportingDocumentBlueprint do |pa, options|
      pa.supporting_documents_for_submitter_based_on_user_permissions(
        pa.supporting_documents,
        user: options[:current_user]
      )
    end
    association :all_submission_version_completed_supporting_documents,
                blueprint: SupportingDocumentBlueprint do |pa, options|
      pa.supporting_documents_for_submitter_based_on_user_permissions(
        pa.all_submission_version_completed_supporting_documents,
        user: options[:current_user]
      )
    end
    association :jurisdiction, blueprint: JurisdictionBlueprint, view: :base
    association :step_code, blueprint: ->(step_code) { step_code.blueprint }
    association :permit_collaborations,
                blueprint: PermitCollaborationBlueprint,
                view: :base do |pa, options|
      if options[:current_user]&.review_staff?
        pa.permit_collaborations(options[:current_user])
      else
        []
      end
    end
    association :permit_block_statuses,
                blueprint: PermitBlockStatusBlueprint do |pa|
      pa.permit_block_statuses.submission
    end
    association :submission_versions,
                blueprint: SubmissionVersionBlueprint,
                view: :extended
  end

  view :pdf_generation do
    include_view :extended

    field :form_json do |pa, options|
      options[:form_json].present? ? options[:form_json] : pa.form_json
    end

    field :submitted_at do |pa, options|
      options[:submitted_at].present? ? options[:submitted_at] : pa.submitted_at
    end

    field :submission_data do |pa, options|
      if options[:submission_data].present?
        options[:submission_data]
      else
        pa.formatted_submission_data
      end
    end
  end

  view :jurisdiction_review_extended do
    include_view :extended
    # reinclude fields to show all data for reviewers, which were filtered out in the extended view due to collaboration
    field :zipfile_url
    field :form_json
    field :submission_data do |pa, _options|
      pa.formatted_submission_data
    end
    association :permit_collaborations,
                blueprint: PermitCollaborationBlueprint,
                view: :base do |pa, _options|
      pa.permit_collaborations
    end
    association :permit_block_statuses,
                blueprint: PermitBlockStatusBlueprint do |pa|
      pa.permit_block_statuses.review
    end
    association :all_submission_version_completed_supporting_documents,
                blueprint: SupportingDocumentBlueprint
    association :submission_versions,
                blueprint: SubmissionVersionBlueprint,
                view: :review_extended
  end

  def self.compliance_permissions(application, options)
    user = options[:current_user]
    return :all unless user

    permissions = application.submission_permissions_for(user)
    return permissions if permissions
    if user.super_admin? || user.review_staff_of?(application.jurisdiction_id)
      return :all
    end

    nil
  end

  view :external_api do
    identifier :id
    fields :status,
           :number,
           :full_address,
           :pid,
           :pin,
           :reference_number,
           :submitted_at,
           :resubmitted_at,
           :issued_at

    field :submission_data do |pa, _options|
      pa.formatted_submission_data_for_external_use
    end

    field :tags do |pa, _options|
      pa.template_tag_list
    end

    field :raw_h2k_files do |pa, _options|
      pa.formatted_raw_h2k_files_for_external_use
    end

    association :template_version,
                blueprint: TemplateVersionBlueprint,
                view: :external_api,
                name: :permit_version
    association :submitter,
                blueprint: UserBlueprint,
                view: :external_api,
                name: :account_holder
  end

  view :external_api_created_draft do
    identifier :id
    fields :number, :status, :permit_project_id

    association :template_version,
                blueprint: TemplateVersionBlueprint,
                view: :external_api,
                name: :template_version
  end

  view :external_api_summary do
    identifier :id
    fields :number, :status

    field :status_label do |pa, _options|
      Constants::ExternalApi::APPLICATION_STATUS_LABELS.fetch(pa.status)
    end

    field :tags do |pa, _options|
      pa.template_tag_list
    end
  end

  view :external_api_v2 do
    identifier :id
    fields :status,
           :number,
           :full_address,
           :pid,
           :pin,
           :reference_number,
           :submitted_at,
           :resubmitted_at,
           :issued_at,
           :permit_project_id

    field :tags do |pa, _options|
      pa.template_tag_list
    end

    field :available_statuses do |pa, _options|
      Constants::ExternalApi.available_statuses_for(pa)
    end

    association :template_version,
                blueprint: TemplateVersionBlueprint,
                view: :external_api
    association :submitter,
                blueprint: UserBlueprint,
                view: :external_api,
                name: :account_holder
    association :submission_versions,
                blueprint: SubmissionVersionBlueprint,
                view: :external_api_index do |pa, _options|
      pa.submission_versions.order(:created_at)
    end
  end

  view :supporting_docs_update do
    identifier :id
    include_view :submission_package

    association :supporting_documents,
                blueprint: SupportingDocumentBlueprint do |pa, options|
      pa.supporting_documents_for_submitter_based_on_user_permissions(
        pa.supporting_documents,
        user: options[:current_user]
      )
    end
    association :all_submission_version_completed_supporting_documents,
                blueprint: SupportingDocumentBlueprint do |pa, options|
      pa.supporting_documents_for_submitter_based_on_user_permissions(
        pa.all_submission_version_completed_supporting_documents,
        user: options[:current_user]
      )
    end
  end
end
