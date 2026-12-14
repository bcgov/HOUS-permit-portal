require "sidekiq/web"
require "sidekiq/cron/web"

Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  if Rails.env.production?
    Sidekiq::Web.use Rack::Auth::Basic do |username, password|
      ActiveSupport::SecurityUtils.secure_compare(
        ::Digest::SHA256.hexdigest(username),
        ::Digest::SHA256.hexdigest(ENV["SIDEKIQ_USERNAME"])
      ) &
        ActiveSupport::SecurityUtils.secure_compare(
          ::Digest::SHA256.hexdigest(password),
          ::Digest::SHA256.hexdigest(ENV["SIDEKIQ_PASSWORD"])
        )
    end
  end

  mount Sidekiq::Web => "/sidekiq"
  mount Rswag::Ui::Engine => "/integrations/api_docs"
  mount Rswag::Api::Engine => "/integrations/api_docs"
  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", :as => :rails_health_check

  scope module: :api, path: :api do
    devise_for :users,
               defaults: {
                 format: :json
               },
               path: "",
               path_names: {
                 sign_in: "login",
                 sign_out: "logout"
               },
               controllers: {
                 sessions: "api/sessions",
                 invitations: "api/invitations",
                 omniauth_callbacks: "api/omniauth_callbacks"
               }

    devise_scope :user do
      get "/validate_token" => "sessions#validate_token"
      delete "/invitation/remove" => "invitations#remove"
      get "/invitations/:invitation_token" => "invitations#show"
      get "/logout" => "sessions#destroy"
      get "/auth/failure" => "omniauth_callbacks#failure"
    end

    get "/submission_contacts/confirm",
        to: "submission_contacts#confirm",
        as: :submission_contact_confirmation

    resources :requirement_blocks, only: %i[create show update destroy] do
      post "restore", on: :member, to: "requirement_blocks#restore"
      post "search", on: :collection, to: "requirement_blocks#index"
      get "auto_compliance_module_configurations",
          on: :collection,
          to: "requirement_blocks#auto_compliance_module_configurations"
    end

    resources :requirement_questions, only: %i[create show update destroy] do
      post "restore", on: :member, to: "requirement_questions#restore"
      post "search", on: :collection, to: "requirement_questions#index"
    end

    resources :notifications, only: %i[index] do
      post "reset_last_read",
           on: :collection,
           to: "notifications#reset_last_read"
    end

    resources :notifications, only: %i[index] do
      post "reset_last_read",
           on: :collection,
           to: "notifications#reset_last_read"
    end

    resources :requirement_templates, only: %i[show create destroy update] do
      post "search", on: :collection, to: "requirement_templates#index"
      get "for_filter", on: :collection
      post "schedule", to: "requirement_templates#schedule", on: :member
      post "force_publish_now",
           to: "requirement_templates#force_publish_now",
           on: :member
      patch "restore", on: :member
      post "template_versions/:id/unschedule",
           on: :collection,
           to: "requirement_templates#unschedule_template_version"
      post "copy", on: :collection

      # Draft workflow endpoints
      member do
        post "create_draft", to: "requirement_templates#create_draft"
        post "validate_config", to: "requirement_templates#validate_config"
      end
      post "jurisdiction_availabilities",
           on: :member,
           to: "requirement_templates#update_jurisdiction_availabilities"

      resource :explainer, only: %i[show update]
      resources :jurisdiction_explainers,
                only: %i[show update],
                param: :jurisdiction_id
    end

    # Draft version-specific endpoints (feedback and previews)
    resources :template_versions, only: [] do
      member do
        delete "discard_draft", to: "template_versions#discard_draft"
        post "promote_draft", to: "template_versions#promote_draft"
        post "validate_config", to: "template_versions#validate_config"
        post "restore_layout", to: "template_versions#restore_layout"
        post "restore_requirement_block",
             to: "template_versions#restore_requirement_block"
        post "invite_draft_previewers",
             to: "template_versions#invite_draft_previewers"
        post "share_draft", to: "template_versions#share_draft"
        patch "toggle_publicly_previewable",
              to: "template_versions#toggle_publicly_previewable"
      end

      resources :template_version_feedbacks,
                only: %i[index create],
                path: "feedbacks" do
        member do
          post "resolve"
          post "unresolve"
        end
      end
    end

    resources :template_version_previews, only: [] do
      member do
        post :revoke_access
        post :unrevoke_access
        post :extend_access
      end
    end

    resources :template_versions, only: %i[index show] do
      get "standardization_preview",
          to: "template_versions#standardization_preview",
          on: :collection
      get "compare_requirements",
          to: "template_versions#compare_requirements",
          on: :member
      get "download_requirement_summary_csv",
          to: "template_versions#download_summary_csv",
          on: :member

      member do
        resources :jurisdictions, only: [] do
          get "jurisdiction_template_version_customization",
              to:
                "template_versions#show_jurisdiction_template_version_customization"
          post "jurisdiction_template_version_customization",
               to:
                 "template_versions#create_or_update_jurisdiction_template_version_customization"
          post "jurisdiction_template_version_customization/promote",
               to:
                 "template_versions#promote_jurisdiction_template_version_customization"
          post "copy_jurisdiction_template_version_customization",
               to:
                 "template_versions#copy_jurisdiction_template_version_customization"
          get "download_customization_csv",
              to: "template_versions#download_customization_csv"
          get "download_customization_json",
              to: "template_versions#download_customization_json"
          get "integration_mapping",
              to: "template_versions#show_integration_mapping"
        end
      end
    end

    resources :integration_mappings, only: [:update]

    resources :jurisdictions, only: %i[index update show create] do
      post "search", on: :collection, to: "jurisdictions#index"
      post "users/search", on: :member, to: "jurisdictions#search_users"
      post "permit_applications/search",
           on: :member,
           to: "jurisdictions#search_permit_applications"
      post "permit_projects/search",
           on: :member,
           to: "jurisdictions#search_permit_projects"
      post "project_meetings/search",
           on: :member,
           to: "jurisdictions#search_project_meetings"
      patch "update_external_api_enabled",
            on: :member,
            to: "jurisdictions#update_external_api_enabled"
      get "locality_type_options", on: :collection
      get "jurisdiction_options", on: :collection
    end

    resources :contacts, only: %i[create update destroy] do
      get "contact_options", on: :collection
    end

    resources :submission_contacts, only: %i[index create update destroy] do
      post :resend_confirmation, on: :member
    end

    resources :geocoder, only: %i[] do
      get "site_options", on: :collection
      get "pids", on: :collection
      get "jurisdiction", on: :collection
      get "pin", on: :collection
      get "pid_details", on: :collection
      get "form_bc_addresses", on: :collection
    end

    resources :project_meetings, only: %i[show] do
      get :download_calendar, on: :member
      resources :notes,
                only: %i[index create],
                controller: "project_meetings/notes" do
        get :download_csv, on: :collection
      end
    end

    resources :permit_applications, only: %i[update show destroy] do
      resources :project_grants,
                only: %i[index create destroy],
                controller: "project_grants"
      collection { patch :reorder }
      post "restore", on: :member
      post "generate_missing_pdfs",
           on: :member,
           to: "permit_applications#generate_missing_pdfs"
      post "download_supporting_documents_zip",
           on: :member,
           to: "permit_applications#download_supporting_documents_zip"
      post "permit_collaborations",
           on: :member,
           to: "permit_applications#create_permit_collaboration"
      post "permit_block_status",
           on: :member,
           to: "permit_applications#create_or_update_permit_block_status"
      delete "permit_collaborations/remove_collaborator_collaborations",
             on: :member,
             to: "permit_applications#remove_collaborator_collaborations"
      post "submit", on: :member
      post "mark_as_viewed", on: :member
      post "acknowledge_published_electives", on: :member
      post "mark_as_unviewed", on: :member
      post "transition_status", on: :member
      post "retrigger_submission_webhook", on: :member
      patch "upload_supporting_document", on: :member
      patch "update_version", on: :member
      patch "revision_requests",
            on: :member,
            to: "permit_applications#update_revision_requests"
      patch "submitter", on: :member, to: "permit_applications#update_submitter"
      patch "submitter_note",
            on: :member,
            to: "permit_applications#update_submitter_note"
      post "revision_requests/finalize",
           on: :member,
           to: "permit_applications#finalize_revision_requests"
      get "download_application_metrics_csv",
          on: :collection,
          to: "permit_applications#download_application_metrics_csv"
      get "download_application_json",
          on: :member,
          to: "permit_applications#download_application_json"

      # New route for Part 3 Step Code
      post "part_3_building/step_code",
           on: :member,
           to: "part3_building/step_codes#create"

      # New route for Part 9 Step Code
      post "part_9_building/step_code",
           on: :member,
           to: "part9_building/step_codes#create"
    end

    resources :project_invitations, param: :token, only: %i[show] do
      member do
        post :accept
        post :decline
      end
    end

    resources :permit_projects, only: %i[show index update create] do
      resources :notes, only: %i[index], controller: "permit_projects/notes" do
        get :download_csv, on: :collection
      end

      resources :memberships,
                only: %i[index create update destroy],
                controller: "permit_projects/memberships" do
        post "search", on: :collection, to: "permit_projects/memberships#index"
        post :reinvite, on: :member
        patch :share_contact_details, on: :member
      end

      resources :project_meetings, path: "meetings", only: %i[create update] do
        post "search", on: :collection, to: "project_meetings#index"
        post :submit, on: :member
        post :withdraw, on: :member
        post :reschedule, on: :member
        post :transition_status, on: :member
        post :mark_as_viewed, on: :member
        post :mark_as_unviewed, on: :member
      end
      get "pinned", on: :collection
      get "jurisdiction_options", on: :collection
      post "search", on: :collection, to: "permit_projects#index"
      post "permit_applications/search",
           on: :member,
           to: "permit_projects#search_permit_applications"
      post "permit_applications",
           on: :member,
           to: "permit_projects#create_permit_applications"
      get "permits", on: :member, to: "permit_projects#show"
      get "overview", on: :member, to: "permit_projects#show"
      member do
        post :pin
        delete :unpin
        post :activities, to: "project_audits#index"
        post :mark_as_viewed
        post :mark_as_unviewed
        post :transition_state
        post :assign_project_review_collaborator
        delete :unassign_project_review_collaborator
      end
      collection { patch :reorder }
    end

    resources :qa_tools, only: [] do
      collection do
        post "permit_projects/full", to: "qa_tools#create_full_permit_project"
        post "permit_applications/:id/autofill",
             to: "qa_tools#autofill_permit_application"
        post "part_3_step_codes/:id/autofill",
             to: "qa_tools#autofill_part_3_step_code"
        post "part_9_step_codes/:id/autofill",
             to: "qa_tools#autofill_part_9_step_code"
      end
    end

    resources :permit_collaborations, only: %i[destroy] do
      post "reinvite", on: :member, to: "permit_collaborations#reinvite"
    end

    patch "profile", to: "users#profile"

    resources :users, only: %i[] do
      get "current_user/license_agreements",
          on: :collection,
          to: "users#license_agreements"
      get "super_admins", on: :collection, to: "users#super_admins"
    end
    resources :users, only: %i[destroy update] do
      patch "restore", on: :member
      patch "accept_eula", on: :member
      post "search", on: :collection, to: "users#index"
      post "resend_confirmation", on: :member
      post "reinvite", on: :member
      post "accept_invitation", on: :member
    end

    resources :end_user_license_agreement, only: %i[index]

    resources :step_codes,
              only: %i[index create destroy update],
              shallow: true do
      get "download_step_code_summary_csv",
          on: :collection,
          to: "step_codes#download_step_code_summary_csv"
      get "download_step_code_metrics_csv",
          on: :collection,
          to: "step_codes#download_step_code_metrics_csv"
      get "download_part_9_step_code_checklists_csv",
          on: :collection,
          to: "step_codes#download_part_9_step_code_checklists_csv"
      get "download_part_3_step_code_checklists_csv",
          on: :collection,
          to: "step_codes#download_part_3_step_code_checklists_csv"
      get "download_step_code_file_uploads_zip",
          on: :collection,
          to: "step_codes#download_step_code_file_uploads_zip"
      post "search", on: :collection, to: "step_codes#index"
      patch "update", on: :member, to: "step_codes#update"
      patch "restore", on: :member, to: "step_codes#restore"
    end

    resources :pre_checks, only: %i[index show create update] do
      post "search", on: :collection, to: "pre_checks#index"
      get "download_pre_check_user_consent_csv",
          on: :collection,
          to: "pre_checks#download_pre_check_user_consent_csv"
      post "submit", on: :member
      patch "mark_viewed", on: :member
      get "pdf_report_url", on: :member
    end

    resources :overheating_codes, only: %i[index show create update destroy] do
      get "generate_pdf", on: :member
      patch "restore", on: :member
    end

    resources :report_documents, only: [] do
      post "share_with_jurisdiction",
           on: :member,
           to: "report_documents#share_with_jurisdiction"
    end

    get "reports", to: "reports#index"
    get "reports/:key", to: "reports#show"
    post "reports/:key/refresh", to: "reports#refresh"
    get "reports/:key/export", to: "reports#export"

    resources :help_video_sections,
              only: %i[index show create update destroy] do
      post "reorder", on: :collection
      post "reorder_videos", on: :member
    end
    resources :help_videos, only: %i[index show create update destroy] do
      post "publish", on: :member
      post "unpublish", on: :member
    end
    resources :info_documents, only: %i[index show create update destroy] do
      post "publish", on: :member
      post "unpublish", on: :member
      post "reorder", on: :collection
    end
    resources :template_categories, only: %i[index create update destroy] do
      post "reorder", on: :collection
      post "reorder_templates", on: :member
    end

    # Controller namespace is Api::Part9Building::*, but we expose path with underscore for continuity
    namespace :part9_building, path: "part_9_building" do
      resources :checklists, only: %i[show update]
      resources :step_codes, only: %i[index create show] do
        get :select_options, on: :collection
        # HUB-5145: Reserved for the staged-checklist flow. The future UI should
        # create Mid-Construction/As-Built envelopes under the existing StepCode
        # report family, then select them via StepCode.current_stage or route
        # stage/checklist context instead of creating another StepCode.
        resources :checklists, only: %i[create], controller: "checklists"
      end
    end

    # Controller namespace is Api::Part3Building::*, but we expose path with underscore for continuity
    namespace :part3_building, path: "part_3_building" do
      resources :step_codes, only: %i[create show] do
        resources :checklists, only: %i[create], controller: "checklists"
      end
      resources :checklists, only: %i[show update]
    end

    post "tags/search", to: "tags#index", as: :tags_search

    get "s3/params" => "storage#upload" # use a storage controller instead of shrine mount since we want api authentication before being able to access
    get "s3/params/download" => "storage#download"
    delete "s3/params/delete" => "storage#delete"

    post "s3/params/multipart" => "storage#create_multipart_upload"
    get "s3/params/multipart/:upload_id/batch" =>
          "storage#batch_presign_multipart_parts"
    post "s3/params/multipart/:upload_id/complete" =>
           "storage#complete_multipart_upload"
    delete "s3/params/multipart/:upload_id" => "storage#abort_multipart_upload"

    resources :site_configuration, only: [] do
      get :show, on: :collection
      put :update, on: :collection
      post :update_jurisdiction_enrollments, on: :collection
      get :jurisdiction_enrollments, on: :collection
    end

    resources :external_api_keys do
      post "revoke", on: :member
    end

    resources :collaborators, only: %i[] do
      collection do
        post "jurisdictions/:jurisdiction_id/search",
             to: "collaborators#collaborator_search"
      end
    end

    resources :digital_seal_validator, only: [:create]

    resources :release_notes, only: %i[index show create update] do
      get "years", on: :collection, to: "release_notes#years"
      get "viewer_context", on: :member, to: "release_notes#viewer_context"
      patch "publish", on: :member, to: "release_notes#publish"
      post "search", on: :collection, to: "release_notes#index"
    end
  end

  scope module: :external_api, path: :external_api do
    namespace :v1 do
      resources :permit_applications, only: %i[show] do
        post "search", on: :collection, to: "permit_applications#index"
        collection do
          resources :versions, as: "template_versions", only: [] do
            get "integration_mapping",
                to: "permit_applications#show_integration_mapping"
          end
        end
      end
    end
    namespace :v2 do
      resources :project_meetings, only: %i[show update]
      resources :permit_projects, only: %i[show] do
        post "search", on: :collection, to: "permit_projects#index"
        patch "state", on: :member, to: "permit_projects#update_state"
        post "permit_applications",
             on: :member,
             to: "permit_projects#create_permit_applications"
      end
      resources :files, only: %i[create]
      resources :revision_reasons, only: %i[index]
      resources :requirement_templates, only: %i[index]
      resources :permit_applications, only: %i[show] do
        post "search", on: :collection, to: "permit_applications#index"
        patch "status", on: :member, to: "permit_applications#update_status"
        get "submission_versions/:submission_version_id",
            on: :member,
            to: "permit_applications#show_submission_version"
        collection do
          resources :versions, as: "template_versions", only: [] do
            get "integration_mapping",
                to: "permit_applications#show_integration_mapping"
          end
        end
      end
    end
  end

  # Webhook routes (outside API scope for external webhook access)
  namespace :webhooks do
    post "archistar", to: "archistar#receive"

    if Rails.env.development?
      get "dev", to: "dev#index"
      post "dev", to: "dev#receive"
    end
  end

  root to: "home#index"

  get "/reset-password" => "home#index", :as => :reset_password
  get "/login" => "home#index", :as => :login
  get "/confirmed" => "home#index", :as => :confirmed
  get "/accept-invitation" => "home#index", :as => :accept_invitation
  get "/*path",
      to: "home#index",
      format: false,
      constraints: ->(req) do
        !req.path.include?("/rails") &&
          !req.path.start_with?("/public", "/vite/assets/")
      end
end
