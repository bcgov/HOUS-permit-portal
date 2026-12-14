require "rails_helper"

RSpec.describe "Api::PermitProjects", type: :request do
  include Devise::Test::IntegrationHelpers

  let(:headers) { { "ACCEPT" => "application/json" } }
  let(:owner) { create(:user, :submitter) }
  let(:other_user) { create(:user, :submitter) }
  let(:jurisdiction) { create(:sub_district) }
  let!(:permit_project) do
    create(:permit_project, owner: owner, jurisdiction: jurisdiction)
  end

  before { sign_in owner }

  def full_member_of_another_project
    outsider = create(:user, :submitter)
    other_application =
      create(
        :permit_application,
        submitter: outsider,
        jurisdiction: jurisdiction
      )
    expect(
      other_application.permit_project.project_memberships.find_by!(
        user: outsider
      )
    ).to be_full
    [outsider, other_application]
  end

  describe "POST /api/permit_projects/search", search: true do
    it "returns paginated results for the owner" do
      create_list(:permit_project, 3, owner: owner)
      reindex_search(PermitProject)
      post "/api/permit_projects/search",
           params: {
             page: 1,
             per_page: 2
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response).to include("data", "meta")
      expect(json_response["data"].size).to eq(2)
      expect(json_response.dig("meta", "total_pages")).to be_present
    end

    it "filters out projects for unrelated users" do
      other_projects = create_list(:permit_project, 2, owner: other_user)
      reindex_search(PermitProject)
      post "/api/permit_projects/search", headers: headers, as: :json

      expect(response).to have_http_status(:ok)
      returned_ids = json_response["data"].map { |proj| proj["id"] }
      expect(returned_ids).to include(permit_project.id)
      expect(returned_ids).not_to include(*other_projects.map(&:id))
    end

    it "excludes a project where the user is Full only on a different project" do
      outsider, other_application = full_member_of_another_project
      PermitProject.reindex
      sign_in outsider

      post "/api/permit_projects/search",
           params: {
             page: 1,
             per_page: 50
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      returned_ids = json_response["data"].map { |proj| proj["id"] }
      expect(returned_ids).to include(other_application.permit_project.id)
      expect(returned_ids).not_to include(permit_project.id)
    end

    it "only shows projects with active meetings when active_meeting is only_show" do
      inactive_project = create(:permit_project, owner: owner)
      create(:project_meeting, :open, permit_project: permit_project)
      create(:project_meeting, :completed, permit_project: inactive_project)
      reindex_search(PermitProject)
      post "/api/permit_projects/search",
           params: {
             page: 1,
             per_page: 50,
             filters: {
               active_meeting: "only_show"
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      returned_ids = json_response["data"].map { |proj| proj["id"] }
      expect(returned_ids).to include(permit_project.id)
      expect(returned_ids).not_to include(inactive_project.id)
    end

    it "hides projects with active meetings when active_meeting is hide" do
      inactive_project = create(:permit_project, owner: owner)
      create(:project_meeting, :scheduled, permit_project: permit_project)
      create(:project_meeting, :withdrawn, permit_project: inactive_project)
      reindex_search(PermitProject)
      post "/api/permit_projects/search",
           params: {
             page: 1,
             per_page: 50,
             filters: {
               active_meeting: "hide"
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      returned_ids = json_response["data"].map { |proj| proj["id"] }
      expect(returned_ids).to include(inactive_project.id)
      expect(returned_ids).not_to include(permit_project.id)
    end
  end

  describe "POST /api/permit_projects" do
    it "creates a permit project for the current user" do
      post "/api/permit_projects",
           params: {
             permit_project: {
               title: "Project Alpha",
               jurisdiction_id: permit_project.jurisdiction_id,
               owner_id: other_user.id,
               project_contact_email: "alpha@example.com"
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:created)
      expect(json_response.dig("data", "owner_id")).to eq(owner.id)
    end

    it "persists geocoder coordinates when pid is blank" do
      post "/api/permit_projects",
           params: {
             permit_project: {
               title: "No PID Project",
               jurisdiction_id: permit_project.jurisdiction_id,
               latitude: 49.691403,
               longitude: -123.147794,
               project_contact_phone: "2505551212"
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:created)
      created = PermitProject.find(json_response.dig("data", "id"))
      expect(created.latitude).to eq(BigDecimal("49.691403"))
      expect(created.longitude).to eq(BigDecimal("-123.147794"))
    end

    it "stores submitted project contact details on the owner membership" do
      owner.update!(phone_number: "2505551212")

      post "/api/permit_projects",
           params: {
             permit_project: {
               title: "Contact Project",
               jurisdiction_id: permit_project.jurisdiction_id,
               project_contact_email: "project-only@example.com"
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:created)
      created = PermitProject.find(json_response.dig("data", "id"))
      membership = created.project_memberships.find_by!(user: owner)
      expect(membership.contact_designation).to eq("primary")
      expect(membership.project_contact_email).to eq("project-only@example.com")
      expect(membership.project_contact_email).not_to eq(owner.email)
      expect(membership.project_contact_phone).to be_nil
    end

    it "rejects a project when no project contact method is submitted" do
      expect do
        post "/api/permit_projects",
             params: {
               permit_project: {
                 title: "No Contact",
                 jurisdiction_id: permit_project.jurisdiction_id
               }
             },
             headers: headers,
             as: :json
      end.not_to change(PermitProject, :count)

      expect(response).to have_http_status(:unprocessable_content)
    end

    it "returns validation errors for invalid payloads" do
      allow(ArbitraryMessageConstruct).to receive(:message).and_return(
        { message: "error" }
      )

      post "/api/permit_projects",
           params: {
             permit_project: {
               title: nil,
               jurisdiction_id: permit_project.jurisdiction_id
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(422)
      expect(json_response.dig("meta", "message", "message")).to be_present
    end
  end

  describe "PATCH /api/permit_projects/:id" do
    it "updates a project for the owner" do
      patch "/api/permit_projects/#{permit_project.id}",
            params: {
              permit_project: {
                title: "New Title"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "title")).to eq("New Title")
    end

    it "lets another Full member rename the project" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :full
      )
      sign_in member

      patch "/api/permit_projects/#{permit_project.id}",
            params: {
              permit_project: {
                title: "From a member"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "title")).to eq("From a member")
    end

    it "forbids an Expanded member from renaming the project" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      patch "/api/permit_projects/#{permit_project.id}",
            params: {
              permit_project: {
                title: "Nope"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_project.reload.title).not_to eq("Nope")
    end

    it "forbids a user who is not a member" do
      sign_in other_user

      patch "/api/permit_projects/#{permit_project.id}",
            params: {
              permit_project: {
                title: "Nope"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
    end

    it "denies a Full member of a different project" do
      outsider, other_application = full_member_of_another_project
      sign_in outsider

      patch "/api/permit_projects/#{permit_project.id}",
            params: {
              permit_project: {
                title: "Nope"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_project.reload.title).not_to eq("Nope")

      patch "/api/permit_projects/#{other_application.permit_project.id}",
            params: {
              permit_project: {
                title: "Mine"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(other_application.permit_project.reload.title).to eq("Mine")
    end
  end

  describe "GET /api/permit_projects/:id" do
    it "returns the project for the owner" do
      meeting = create(:project_meeting, :open, permit_project: permit_project)
      note = create(:note, noteable: meeting, user: owner)

      get "/api/permit_projects/#{permit_project.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(permit_project.id)
      expect(json_response.dig("data", "notes", 0, "id")).to eq(note.id)
    end

    it "denies a Full member of a different project" do
      outsider, other_application = full_member_of_another_project
      sign_in outsider

      get "/api/permit_projects/#{permit_project.id}", headers: headers

      expect(response).to have_http_status(:forbidden)

      get "/api/permit_projects/#{other_application.permit_project.id}",
          headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(
        other_application.permit_project.id
      )
    end
  end

  describe "GET /api/permit_projects/:id with sandbox scoping" do
    let(:review_manager) do
      create(:user, :review_manager, jurisdiction: jurisdiction)
    end
    # Jurisdictions auto-create :published and :scheduled sandboxes on create
    let(:sandbox) { jurisdiction.sandboxes.published.first }
    let(:other_sandbox) { jurisdiction.sandboxes.scheduled.first }
    let!(:sandboxed_project) do
      create(
        :permit_project,
        owner: review_manager,
        jurisdiction: jurisdiction,
        sandbox: sandbox
      )
    end
    let!(:live_project) do
      create(:permit_project, owner: owner, jurisdiction: jurisdiction)
    end

    before { sign_in review_manager }

    it "returns 404 when the staff user has no sandbox selected but project is sandboxed" do
      get "/api/permit_projects/#{sandboxed_project.id}", headers: headers

      expect(response).to have_http_status(:not_found)
    end

    it "returns 404 when the staff user's sandbox does not match the project's sandbox" do
      get "/api/permit_projects/#{sandboxed_project.id}",
          headers: headers.merge("X-Sandbox-ID" => other_sandbox.id)

      expect(response).to have_http_status(:not_found)
    end

    it "returns 200 when the staff user's sandbox matches the project's sandbox" do
      get "/api/permit_projects/#{sandboxed_project.id}",
          headers: headers.merge("X-Sandbox-ID" => sandbox.id)

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(sandboxed_project.id)
    end

    it "returns 404 when the staff user has a sandbox selected but project is non-sandboxed" do
      get "/api/permit_projects/#{live_project.id}",
          headers: headers.merge("X-Sandbox-ID" => sandbox.id)

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "GET /api/permit_projects/pinned" do
    it "returns pinned projects for the user" do
      owner.pinned_projects.create(permit_project: permit_project)

      get "/api/permit_projects/pinned", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response["data"].map { |p| p["id"] }).to include(
        permit_project.id
      )
    end
  end

  describe "POST /api/permit_projects/:id/pin" do
    it "pins the project for the user" do
      post "/api/permit_projects/#{permit_project.id}/pin", headers: headers

      expect(response).to have_http_status(:ok)
      expect(owner.pinned_projects.reload.count).to eq(1)
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      expect {
        post "/api/permit_projects/#{permit_project.id}/pin", headers: headers
      }.not_to change(PinnedProject, :count)

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "DELETE /api/permit_projects/:id/unpin" do
    it "unpins the project for the user" do
      owner.pinned_projects.create(permit_project: permit_project)

      delete "/api/permit_projects/#{permit_project.id}/unpin", headers: headers

      expect(response).to have_http_status(:ok)
      expect(owner.pinned_projects.reload.count).to eq(0)
    end

    it "denies a Full member of a different project" do
      owner.pinned_projects.create(permit_project: permit_project)
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      delete "/api/permit_projects/#{permit_project.id}/unpin", headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(owner.pinned_projects.reload.count).to eq(1)
    end
  end

  describe "GET /api/permit_projects/jurisdiction_options" do
    it "returns jurisdiction options" do
      get "/api/permit_projects/jurisdiction_options", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response["data"]).not_to be_empty
      expect(json_response["data"].first).to include("label", "value")
    end
  end

  describe "POST /api/permit_projects/:id/permit_applications/search",
           search: true do
    it "returns permit applications for a project" do
      create(
        :permit_application,
        permit_project: permit_project,
        submitter: owner
      )
      reindex_search(PermitApplication)
      post "/api/permit_projects/#{permit_project.id}/permit_applications/search",
           params: {
             page: 1,
             per_page: 1
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response).to include("data", "meta")
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      post "/api/permit_projects/#{permit_project.id}/permit_applications/search",
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "POST /api/permit_projects/:id/permit_applications" do
    let(:requirement_template) do
      create(:live_requirement_template_with_sections)
    end
    let!(:template_version) do
      create(
        :template_version,
        requirement_template: requirement_template,
        form_json: requirement_template.to_form_json,
        status: "published"
      )
    end

    it "bulk creates permit applications for a project" do
      post "/api/permit_projects/#{permit_project.id}/permit_applications",
           params: {
             permit_applications: [
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: permit_project.jurisdiction_id
               }
             ]
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response).to include("data", "meta")
      expect(json_response["data"].size).to eq(1)
      application = PermitApplication.find(json_response["data"].first["id"])
      expect(application.created_by).to eq(owner)
      expect(application.submitter).to eq(owner)
      expect(application.nickname).to be_nil
      expect(json_response["data"].first["created_by"]).to include(
        "type" => "User",
        "id" => owner.id,
        "name" => owner.name
      )
      expect(json_response["data"].first["can_open"]).to be true
      expect(json_response["data"].first["created_by"]).not_to have_key("email")
    end

    it "attributes a reviewer's draft to the jurisdiction and lets that jurisdiction's staff see it",
       search: true do
      reviewer = create(:user, :reviewer, jurisdiction:)
      colleague = create(:user, :reviewer, jurisdiction:)
      outsider = create(:user, :reviewer)
      primary_user = create(:user, :submitter)
      primary =
        create(
          :project_membership,
          permit_project: permit_project,
          user: primary_user,
          access: :full
        )
      primary.update!(
        contact_designation: :primary,
        project_contact_email: "primary@example.com"
      )
      sign_in reviewer

      post "/api/permit_projects/#{permit_project.id}/permit_applications",
           params: {
             permit_applications: [
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: permit_project.jurisdiction_id
               }
             ]
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      application = PermitApplication.find(json_response["data"].first["id"])
      expect(application.created_by).to eq(jurisdiction)
      expect(application.submitter).to eq(primary_user)
      expect(application.submitter_membership).to eq(primary)
      expect(application.nickname).to be_nil
      expect(json_response["data"].first["created_by"]).to eq(
        "id" => jurisdiction.id,
        "type" => "Jurisdiction",
        "name" => jurisdiction.qualified_name
      )
      expect(response.body).not_to include(reviewer.email)
      expect(permit_project.recent_permit_applications(colleague)).to include(
        application
      )
      expect(
        permit_project.recent_permit_applications(outsider)
      ).not_to include(application)

      reindex_search(PermitApplication)
      sign_in colleague
      post "/api/permit_projects/#{permit_project.id}/permit_applications/search",
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response["data"].map { |row| row["id"] }).to include(
        application.id
      )

      sign_in outsider
      post "/api/permit_projects/#{permit_project.id}/permit_applications/search",
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
    end

    it "publishes one creation message per application when a reviewer adds them" do
      reviewer = create(:user, :reviewer, jurisdiction:)
      sign_in reviewer

      post "/api/permit_projects/#{permit_project.id}/permit_applications",
           params: {
             note: "Please complete these applications.",
             permit_applications: [
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: permit_project.jurisdiction_id
               },
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: permit_project.jurisdiction_id
               }
             ]
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      applications = PermitApplication.where(permit_project: permit_project)
      notes =
        Note.where(
          noteable_type: "PermitApplication",
          noteable_id: applications.select(:id)
        )
      expect(notes.size).to eq(2)
      expect(notes).to all(
        have_attributes(kind: "creation_message", user: reviewer)
      )
      expect(notes.map(&:published_at)).to all(be_present)
      expect(notes.map { |note| Note.plain_body(note.body) }).to all(
        eq("Please complete these applications.")
      )
    end

    it "notifies the project owner once when a reviewer adds applications" do
      reviewer = create(:user, :reviewer, jurisdiction:)
      sign_in reviewer
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(:notify_applications_added).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )

      post "/api/permit_projects/#{permit_project.id}/permit_applications",
           params: {
             note: "Please complete these applications.",
             permit_applications: [
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: permit_project.jurisdiction_id
               },
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: permit_project.jurisdiction_id
               }
             ]
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      created_ids = json_response["data"].map { |row| row["id"] }
      expect(created_ids.size).to eq(2)

      expect(NotificationPushJob).to have_received(:perform_async).once
      expect(NotificationPushJob).to have_received(:perform_async) do |hash|
        payload = hash[owner.id]
        expect(payload["action_type"]).to eq("applications_added")
        expect(
          payload.dig("object_data", "applications").map { |app| app["id"] }
        ).to match_array(created_ids)
        expect(payload.dig("object_data", "note")).to eq(
          "Please complete these applications."
        )
      end
      expect(PermitHubMailer).to have_received(:notify_applications_added).once
      expect(PermitHubMailer).to have_received(
        :notify_applications_added
      ) do |project, applications, note, user|
        expect(project).to eq(permit_project)
        expect(applications.map(&:id)).to match_array(created_ids)
        expect(note).to eq("Please complete these applications.")
        expect(user).to eq(owner)
      end
    end

    it "does not create a note for a blank message" do
      reviewer = create(:user, :reviewer, jurisdiction:)
      sign_in reviewer

      expect do
        post "/api/permit_projects/#{permit_project.id}/permit_applications",
             params: {
               note: "<p></p>",
               permit_applications: [
                 {
                   template_version_id: template_version.id,
                   jurisdiction_id: permit_project.jurisdiction_id
                 }
               ]
             },
             headers: headers,
             as: :json
      end.not_to change(Note, :count)

      expect(response).to have_http_status(:ok)
    end

    it "does not create a note when the owner adds applications" do
      allow(NotificationService).to receive(:publish_applications_added_event)

      expect do
        post "/api/permit_projects/#{permit_project.id}/permit_applications",
             params: {
               note: "Please complete these applications.",
               permit_applications: [
                 {
                   template_version_id: template_version.id,
                   jurisdiction_id: permit_project.jurisdiction_id
                 }
               ]
             },
             headers: headers,
             as: :json
      end.not_to change(Note, :count)

      expect(response).to have_http_status(:ok)
      expect(NotificationService).not_to have_received(
        :publish_applications_added_event
      )
    end

    it "returns errors when any payload is invalid" do
      errors_double =
        instance_double(
          ActiveModel::Errors,
          full_messages: ["Something went wrong"]
        )
      allow_any_instance_of(PermitApplication).to receive(:save).and_return(
        false
      )
      allow_any_instance_of(PermitApplication).to receive(:errors).and_return(
        errors_double
      )

      post "/api/permit_projects/#{permit_project.id}/permit_applications",
           params: {
             permit_applications: [
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: permit_project.jurisdiction_id
               },
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: permit_project.jurisdiction_id
               }
             ]
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:bad_request)
      expect(json_response.dig("meta", "message", "message")).to eq(
        "Something went wrong"
      )
    end

    it "denies a Full member of a different project" do
      outsider, other_application = full_member_of_another_project
      sign_in outsider

      expect {
        post "/api/permit_projects/#{permit_project.id}/permit_applications",
             params: {
               permit_applications: [
                 {
                   template_version_id: template_version.id,
                   jurisdiction_id: permit_project.jurisdiction_id
                 }
               ]
             },
             headers: headers,
             as: :json
      }.not_to change { permit_project.permit_applications.count }

      expect(response).to have_http_status(:forbidden)

      post "/api/permit_projects/#{other_application.permit_project.id}/permit_applications",
           params: {
             permit_applications: [
               {
                 template_version_id: template_version.id,
                 jurisdiction_id: other_application.jurisdiction_id
               }
             ]
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(other_application.permit_project.permit_applications.count).to eq(
        2
      )
    end
  end
end
