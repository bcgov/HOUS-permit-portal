require "rails_helper"

RSpec.describe "Api::PermitApplications", type: :request do
  include Devise::Test::IntegrationHelpers

  let(:headers) { { "ACCEPT" => "application/json" } }
  let(:submitter) { create(:user, :submitter) }
  let(:other_user) { create(:user, :submitter) }
  let(:jurisdiction) { create(:sub_district) }
  let(:requirement_template) do
    create(:live_requirement_template_with_sections)
  end
  let(:template_version) do
    create(
      :template_version,
      requirement_template: requirement_template,
      form_json: requirement_template.to_form_json,
      status: "published"
    )
  end
  let(:permit_application) do
    create(
      :permit_application,
      submitter: submitter,
      template_version: template_version,
      jurisdiction: jurisdiction
    )
  end
  let(:permit_project) { permit_application.permit_project }
  let(:project_and_template_changes) do
    other_project = create(:permit_project)
    {
      "permit_project_id" => other_project.id,
      "template_version_id" => create(:template_version, status: :draft).id,
      "jurisdiction_id" => other_project.jurisdiction_id,
      "full_address" => "456 Other Street",
      "pin" => "111222",
      "pid" => "123456789"
    }
  end

  before do
    sign_in submitter
    allow(TemplateVersion).to receive(:cached_published_ids).and_return(
      [template_version.id]
    )
    allow(SiteConfiguration).to receive(:inbox_enabled?).and_return(true)
  end

  def signed_submission_data
    {
      submission_data: {
        data: {
          "section-completion-key" => {
            signed: true
          }
        }
      }
    }
  end

  def cached_file_data
    file = File.open("spec/support/signed_converted.pdf", binmode: true)
    uploaded_file = Shrine.upload(file, :cache, metadata: false)
    uploaded_file.metadata.merge!(
      "size" => File.size(file.path),
      "mime_type" => "application/pdf",
      "filename" => "test.pdf"
    )
    uploaded_file.data
  ensure
    file&.close
  end

  def full_member_of_another_project
    outsider = create(:user, :submitter)
    other_application =
      create(
        :permit_application,
        submitter: outsider,
        jurisdiction: jurisdiction,
        template_version: template_version
      )
    expect(
      other_application.permit_project.project_memberships.find_by!(
        user: outsider
      )
    ).to be_full
    [outsider, other_application]
  end

  describe "GET /api/permit_applications/:id" do
    it "returns the permit application for the submitter" do
      get "/api/permit_applications/#{permit_application.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(permit_application.id)
    end

    it "forbids access for unrelated users" do
      sign_in other_user

      get "/api/permit_applications/#{permit_application.id}", headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(json_response.dig("meta", "message", "message")).to be_present
    end

    it "returns the permit application for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      get "/api/permit_applications/#{permit_application.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(permit_application.id)
    end

    it "forbids a Limited member from opening the application" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      get "/api/permit_applications/#{permit_application.id}", headers: headers

      expect(response).to have_http_status(:forbidden)
    end

    it "includes reference files for a member who can open the application only after the package is sent" do
      submitted =
        create(
          :permit_application,
          :newly_submitted,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction
        )
      revision_request =
        create(
          :supporting_document_revision_request,
          submission_version: submitted.latest_submission_version
        )
      reference =
        create(:revision_reference_document, revision_request: revision_request)
      reference_ids = -> do
        (
          json_response.dig("data", "submission_versions") || []
        ).flat_map do |version|
          (version["revision_requests"] || []).flat_map do |request|
            (request["revision_reference_documents"] || []).map do |doc|
              doc["id"]
            end
          end
        end
      end

      get "/api/permit_applications/#{submitted.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(reference_ids.call).not_to include(reference.id)

      allow(NotificationService).to receive(
        :publish_application_revisions_request_event
      )
      submitted.finalize_revision_requests!

      get "/api/permit_applications/#{submitted.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(reference_ids.call).to include(reference.id)

      expanded = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: submitted.permit_project,
        user: expanded,
        access: :expanded
      )
      sign_in expanded
      get "/api/permit_applications/#{submitted.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(reference_ids.call).to include(reference.id)

      standard = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: submitted.permit_project,
        user: standard,
        access: :limited
      )
      sign_in standard
      get "/api/permit_applications/#{submitted.id}", headers: headers

      expect(response).to have_http_status(:forbidden)
    end

    it "forbids review staff from opening a new draft" do
      sign_in create(:user, :reviewer, jurisdiction: jurisdiction)

      get "/api/permit_applications/#{permit_application.id}", headers: headers

      expect(response).to have_http_status(:forbidden)
    end

    it "lets review staff open a new draft when the project has an active meeting" do
      sign_in create(:user, :reviewer, jurisdiction: jurisdiction)
      create(:project_meeting, :open, permit_project: permit_project)

      get "/api/permit_applications/#{permit_application.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(permit_application.id)
    end

    it "returns active project meeting metadata for the submitter" do
      active_meeting =
        create(:project_meeting, :open, permit_project: permit_project)

      get "/api/permit_applications/#{permit_application.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "has_active_project_meeting")).to be(
        true
      )
      expect(json_response.dig("data", "active_project_meeting_id")).to eq(
        active_meeting.id
      )
    end

    it "denies a Full member of a different project" do
      outsider, other_application = full_member_of_another_project
      sign_in outsider

      get "/api/permit_applications/#{permit_application.id}", headers: headers

      expect(response).to have_http_status(:forbidden)

      get "/api/permit_applications/#{other_application.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(other_application.id)
    end
  end

  describe "GET /api/permit_applications/:id/download_application_json" do
    let(:reviewer) { create(:user, :reviewer, jurisdiction: jurisdiction) }
    let(:submitted_application) do
      create(
        :permit_application,
        :newly_submitted,
        submitter: submitter,
        template_version: template_version,
        jurisdiction: jurisdiction
      )
    end

    it "returns external API JSON for review staff" do
      sign_in reviewer

      get "/api/permit_applications/#{submitted_application.id}/download_application_json",
          headers: headers

      body = JSON.parse(response.body)

      expect(response).to have_http_status(:ok)
      expect(response.content_type).to include("application/json")
      expected_filename =
        PermitApplicationGeneratedFileNamer.new(
          submitted_application
        ).permit_application_json
      expect(response.headers["Content-Disposition"]).to include(
        expected_filename
      )
      expect(body["id"]).to eq(submitted_application.id)
      expect(body).to include("submission_data")
    end

    it "forbids submitters from downloading reviewer JSON" do
      get "/api/permit_applications/#{submitted_application.id}/download_application_json",
          headers: headers

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "PATCH /api/permit_applications/:id" do
    it "updates the nickname without changing the project, property or template" do
      original =
        permit_application.attributes.slice(*project_and_template_changes.keys)
      patch "/api/permit_applications/#{permit_application.id}",
            params: {
              permit_application:
                project_and_template_changes.merge(nickname: "Updated Draft")
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "nickname")).to eq("Updated Draft")
      expect(permit_application.reload.attributes).to include(original)
    end

    it "updates step_code_stage" do
      patch "/api/permit_applications/#{permit_application.id}",
            params: {
              permit_application: {
                step_code_stage: "as_built"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "step_code_stage")).to eq("as_built")
      expect(permit_application.reload.step_code_stage).to eq("as_built")
    end

    it "does not allow submitter_id updates" do
      patch "/api/permit_applications/#{permit_application.id}",
            params: {
              permit_application: {
                submitter_id: other_user.id
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(permit_application.reload.submitter_id).to eq(submitter.id)
    end

    it "returns forbidden for non-collaborators" do
      sign_in other_user

      patch "/api/permit_applications/#{permit_application.id}",
            params: {
              permit_application: {
                nickname: "Nope"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
    end

    it "updates a draft for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      patch "/api/permit_applications/#{permit_application.id}",
            params: {
              permit_application: {
                nickname: "Expanded edit"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(permit_application.reload.nickname).to eq("Expanded edit")
    end

    it "forbids a Limited member from editing the application" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      patch "/api/permit_applications/#{permit_application.id}",
            params: {
              permit_application: {
                nickname: "Nope"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload.nickname).not_to eq("Nope")
    end

    it "denies a Full member of a different project" do
      outsider, other_application = full_member_of_another_project
      sign_in outsider

      patch "/api/permit_applications/#{permit_application.id}",
            params: {
              permit_application: {
                nickname: "Nope"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload.nickname).not_to eq("Nope")

      patch "/api/permit_applications/#{other_application.id}",
            params: {
              permit_application: {
                nickname: "Mine"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(other_application.reload.nickname).to eq("Mine")
    end
  end

  describe "POST /api/permit_applications/:id/submit" do
    context "digital seal checks" do
      let(:field_key) { "section|RBblock|design_file" }
      let(:document) do
        create(
          :supporting_document,
          permit_application: permit_application,
          data_key: field_key
        )
      end
      let(:answers) do
        {
          "data" => {
            "section" => {
              field_key => [
                {
                  "id" => document.file_id,
                  "modelId" => document.id,
                  "originalName" => "drawing.pdf"
                }
              ]
            },
            "section-completion-key" => {
              "signed" => true
            }
          }
        }
      end

      before do
        allow_any_instance_of(TemplateVersion).to receive(
          :lookup_props
        ).and_return(
          field_key => {
            "computedCompliance" => {
              "module" => "DigitalSealValidator"
            }
          }
        )
      end

      it "saves final-request uploads but blocks pending checks without creating a version or package" do
        expect(ZipfileJob).not_to receive(:perform_async)
        expect(AutomatedCompliance::DigitalSealValidatorJob).to receive(
          :perform_async
        ).with(permit_application.id)
        post "/api/permit_applications/#{permit_application.id}/submit",
             params: {
               permit_application: {
                 submission_data: answers
               }
             },
             headers: headers,
             as: :json
        expect(response).to have_http_status(422)
        expect(
          json_response.dig("meta", "digital_seal_checks", "pending_count")
        ).to eq(1)
        expect(json_response.dig("meta", "message", "message")).to include(
          "draft has been saved"
        )
        expect(permit_application.reload.submission_data).to eq(answers)
        expect(permit_application).to be_new_draft
        expect(permit_application.submission_versions).to be_empty
      end

      it "enforces the guard for direct model submissions too" do
        permit_application.update!(submission_data: answers)
        expect { permit_application.submit! }.to raise_error(
          AASM::InvalidTransition
        )
        expect(permit_application.reload.submission_versions).to be_empty
      end

      it "allows an unsigned result and snapshots it at submission" do
        document.update!(compliance_data: { status: "success", result: [] })
        post "/api/permit_applications/#{permit_application.id}/submit",
             params: {
               permit_application: {
                 submission_data: answers
               }
             },
             headers: headers,
             as: :json
        expect(response).to have_http_status(:ok)
        result =
          permit_application
            .reload
            .latest_submission_version
            .report_snapshot
            .dig("reports", "application", "digital_seal_results", field_key, 0)
        expect(result["status"]).to eq("not_found")
      end

      it "allows a recorded service failure and reports it without the raw error" do
        document.update!(
          compliance_data: {
            status: "failed",
            error: "PRIVATE VALIDATOR DETAIL"
          }
        )
        post "/api/permit_applications/#{permit_application.id}/submit",
             params: {
               permit_application: {
                 submission_data: answers
               }
             },
             headers: headers,
             as: :json
        expect(response).to have_http_status(:ok)
        expect(
          json_response.dig("data", "digital_seal_checks", "failed_count")
        ).to eq(1)
        snapshot =
          permit_application.reload.latest_submission_version.report_snapshot
        expect(
          snapshot.dig(
            "reports",
            "application",
            "digital_seal_results",
            field_key,
            0,
            "status"
          )
        ).to eq("failed")
        expect(snapshot.to_json).not_to include("PRIVATE VALIDATOR DETAIL")
      end

      it "blocks resubmission while preserving the previous version" do
        old =
          create(:submission_version, permit_application: permit_application)
        create(:revision_request, submission_version: old)
        permit_application.update!(status: :revisions_requested)
        post "/api/permit_applications/#{permit_application.id}/submit",
             params: {
               permit_application: {
                 submission_data: answers
               }
             },
             headers: headers,
             as: :json
        expect(response).to have_http_status(422)
        expect(permit_application.reload).to be_revisions_requested
        expect(permit_application.submission_versions.pluck(:id)).to eq(
          [old.id]
        )
      end
    end

    it "submits without changing the project, property or template" do
      original =
        permit_application.attributes.slice(*project_and_template_changes.keys)
      post "/api/permit_applications/#{permit_application.id}/submit",
           params: {
             permit_application:
               signed_submission_data.merge(project_and_template_changes)
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response).to include("data", "meta")
      expect(permit_application.reload.attributes).to include(original)
    end

    it "submits a draft for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      post "/api/permit_applications/#{permit_application.id}/submit",
           params: {
             permit_application: signed_submission_data
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(permit_application.reload).to be_newly_submitted
      expect(permit_application.latest_submission_version.submitted_by).to eq(
        member
      )
    end

    it "forbids a Limited member from submitting a draft" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      post "/api/permit_applications/#{permit_application.id}/submit",
           params: {
             permit_application: signed_submission_data
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload).to be_new_draft
    end

    it "resubmits a revision request for an Expanded member" do
      version =
        create(:submission_version, permit_application: permit_application)
      create(:revision_request, submission_version: version)
      permit_application.update!(
        status: :revisions_requested,
        submission_data: signed_submission_data[:submission_data]
      )
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      post "/api/permit_applications/#{permit_application.id}/submit",
           params: {
             permit_application: signed_submission_data
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(permit_application.reload).to be_resubmitted
    end

    it "forbids a Limited member from resubmitting a revision request" do
      version =
        create(:submission_version, permit_application: permit_application)
      create(:revision_request, submission_version: version)
      permit_application.update!(
        status: :revisions_requested,
        submission_data: signed_submission_data[:submission_data]
      )
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      post "/api/permit_applications/#{permit_application.id}/submit",
           params: {
             permit_application: signed_submission_data
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload).to be_revisions_requested
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      post "/api/permit_applications/#{permit_application.id}/submit",
           params: {
             permit_application: signed_submission_data
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload).to be_new_draft
    end

    it "submits when the permit type advises a project meeting" do
      create(
        :jurisdiction_template_version_customization,
        jurisdiction: jurisdiction,
        template_version: template_version,
        requires_project_meeting: true
      )

      post "/api/permit_applications/#{permit_application.id}/submit",
           params: {
             permit_application: {
               submission_data: {
                 data: {
                   "section-completion-key" => {
                     signed: true
                   }
                 }
               }
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "requires_project_meeting")).to be(true)
    end

    it "keeps the submitter note on the version that had the requests" do
      revision_application =
        create(
          :permit_application,
          :revisions_requested,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction,
          submission_data: {
            "data" => {
              "section-completion-key" => {
                "signed" => true
              }
            }
          }
        )
      requested_version = revision_application.latest_submission_version

      patch "/api/permit_applications/#{revision_application.id}/submitter_note",
            params: {
              permit_application: {
                submitter_note:
                  "I will submit the demolition application next week."
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(requested_version.reload.submitter_note).to eq(
        "<p>I will submit the demolition application next week.</p>"
      )
      expect(
        requested_version.notes.submitter_message.first.published_at
      ).to be_nil

      post "/api/permit_applications/#{revision_application.id}/submit",
           params: {
             permit_application: {
               submitter_note: "Updated before submit.",
               submission_data: revision_application.submission_data
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(revision_application.reload).to be_resubmitted
      expect(requested_version.reload.submitter_note).to eq(
        "<p>Updated before submit.</p>"
      )
      expect(
        requested_version.notes.submitter_message.first.published_at
      ).to be_present
      expect(
        revision_application.latest_submission_version.submitter_note
      ).to be_nil
    end

    it "associates revision fulfillment files with the resubmitted version" do
      revision_application =
        create(
          :permit_application,
          :revisions_requested,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction,
          submission_data: {
            "data" => {
              "section-completion-key" => {
                "signed" => true
              }
            }
          }
        )
      requested_version = revision_application.latest_submission_version
      document_request =
        create(
          :supporting_document_revision_request,
          submission_version: requested_version
        )
      fulfillment =
        create(
          :supporting_document,
          permit_application: revision_application,
          revision_request: document_request
        )

      post "/api/permit_applications/#{revision_application.id}/submit",
           params: {
             permit_application: {
               submission_data: revision_application.submission_data
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      response_version = revision_application.reload.latest_submission_version
      expect(response_version.id).not_to eq(requested_version.id)
      expect(fulfillment.reload.submission_version_id).to eq(
        response_version.id
      )
      expect(document_request.reload.submission_version_id).to eq(
        requested_version.id
      )
    end
  end

  describe "POST /api/permit_applications/:id/mark_as_viewed" do
    let(:reviewer) { create(:user, :reviewer, jurisdiction: jurisdiction) }
    let(:submitted_application) do
      create(
        :permit_application,
        :newly_submitted,
        submitter: submitter,
        template_version: template_version,
        jurisdiction: jurisdiction
      )
    end

    it "marks the application as viewed for review staff" do
      sign_in reviewer

      post "/api/permit_applications/#{submitted_application.id}/mark_as_viewed",
           headers: headers

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(submitted_application.id)
    end
  end

  describe "POST /api/permit_applications/:id/acknowledge_published_electives" do
    let(:field_id) { SecureRandom.uuid }
    let(:newer_field_id) { SecureRandom.uuid }
    let(:customization) do
      create(
        :jurisdiction_template_version_customization,
        jurisdiction: jurisdiction,
        template_version: template_version
      )
    end

    it "acknowledges the loaded change and leaves a newer publish unseen" do
      permit_application
      loaded =
        customization.customization_changes.create!(
          enabled_components: [{ "id" => field_id, "label" => "Site plan" }],
          disabled_components: [],
          optional_components: [],
          created_at: 2.hours.ago
        )
      customization.customization_changes.create!(
        enabled_components: [
          { "id" => newer_field_id, "label" => "Elevation" }
        ],
        disabled_components: [],
        optional_components: [],
        created_at: 1.hour.ago
      )
      customization.update_column(
        :customizations,
        {
          "requirement_block_changes" => {
            "block-1" => {
              "enabled_elective_field_ids" => [field_id, newer_field_id],
              "optional_elective_field_ids" => [],
              "enabled_elective_field_reasons" => {
                field_id => "bylaw",
                newer_field_id => "bylaw"
              }
            }
          }
        }
      )

      post "/api/permit_applications/#{permit_application.id}/acknowledge_published_electives",
           params: {
             customization_change_id: loaded.id
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response["data"]).to be_nil
      permit_application.reload
      expect(permit_application.acknowledged_customization_change_id).to eq(
        loaded.id
      )
      expect(permit_application.unseen_elective_field_ids).to eq(
        [newer_field_id]
      )
    end

    it "forbids a submitter when the application is not a draft" do
      submitted =
        create(
          :permit_application,
          :newly_submitted,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction
        )

      post "/api/permit_applications/#{submitted.id}/acknowledge_published_electives",
           params: {
             customization_change_id: SecureRandom.uuid
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(json_response.dig("meta", "message", "message")).to be_present
      expect(submitted.reload.acknowledged_customization_change_id).to be_nil
    end

    it "forbids a user without submission edit permission" do
      sign_in other_user

      post "/api/permit_applications/#{permit_application.id}/acknowledge_published_electives",
           params: {
             customization_change_id: SecureRandom.uuid
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(json_response.dig("meta", "message", "message")).to be_present
      expect(
        permit_application.reload.acknowledged_customization_change_id
      ).to be_nil
    end

    it "acknowledges for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      post "/api/permit_applications/#{permit_application.id}/acknowledge_published_electives",
           params: {
             customization_change_id: SecureRandom.uuid
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
    end

    it "forbids a Limited member from acknowledging published electives" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      post "/api/permit_applications/#{permit_application.id}/acknowledge_published_electives",
           params: {
             customization_change_id: SecureRandom.uuid
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(
        permit_application.reload.acknowledged_customization_change_id
      ).to be_nil
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      post "/api/permit_applications/#{permit_application.id}/acknowledge_published_electives",
           params: {
             customization_change_id: SecureRandom.uuid
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(
        permit_application.reload.acknowledged_customization_change_id
      ).to be_nil
    end
  end

  describe "PATCH /api/permit_applications/:id/revision_requests" do
    let(:reviewer) { create(:user, :reviewer, jurisdiction: jurisdiction) }
    let(:submitted_application) do
      create(
        :permit_application,
        :newly_submitted,
        submitter: submitter,
        template_version: template_version,
        jurisdiction: jurisdiction
      )
    end

    it "updates revision requests for review staff" do
      sign_in reviewer

      patch "/api/permit_applications/#{submitted_application.id}/revision_requests",
            params: {
              submission_version: {
                revision_requests_attributes: []
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(submitted_application.id)
    end

    it "persists a document request whose reference files stay out of the submission" do
      sign_in reviewer

      patch "/api/permit_applications/#{submitted_application.id}/revision_requests",
            params: {
              submission_version: {
                revision_requests_attributes: [
                  {
                    type: "SupportingDocumentRevisionRequest",
                    user_id: reviewer.id,
                    title: "Site plan",
                    comment: "Please provide a current site plan.",
                    revision_reference_documents_attributes: [
                      { file: cached_file_data },
                      { file: cached_file_data }
                    ]
                  }
                ]
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      request =
        submitted_application
          .reload
          .latest_submission_version
          .revision_requests
          .last
      expect(request).to be_a(SupportingDocumentRevisionRequest)
      expect(request.revision_reference_documents.count).to eq(2)
      expect(
        submitted_application.all_submission_version_completed_supporting_documents
      ).to be_empty
      completed_ids =
        json_response
          .dig("data", "all_submission_version_completed_supporting_documents")
          &.map { |doc| doc["id"] }
      expect(completed_ids).to eq([])
      expect(
        json_response
          .dig("data", "supporting_documents")
          &.map { |doc| doc["id"] }
      ).to eq([])
    end

    it "hides a document request from the submitter until finalize" do
      document_request =
        create(
          :supporting_document_revision_request,
          submission_version: submitted_application.latest_submission_version
        )
      create(:revision_reference_document, revision_request: document_request)
      create(:revision_reference_document, revision_request: document_request)

      sign_in submitter
      get "/api/permit_applications/#{submitted_application.id}",
          headers: headers

      expect(response).to have_http_status(:ok)
      version =
        json_response
          .dig("data", "submission_versions")
          &.find do |sv|
            sv["id"] == submitted_application.latest_submission_version.id
          end
      expect(version.fetch("revision_requests", [])).to eq([])
      expect(version["jurisdiction_note"]).to be_nil

      allow(NotificationService).to receive(
        :publish_application_revisions_request_event
      )
      create(
        :note,
        noteable: submitted_application.latest_submission_version,
        kind: :jurisdiction_message,
        body: "<p>Please see the attached examples.</p>",
        user: reviewer
      )
      submitted_application.finalize_revision_requests!

      get "/api/permit_applications/#{submitted_application.id}",
          headers: headers

      version =
        json_response
          .dig("data", "submission_versions")
          &.find do |sv|
            sv["id"] == submitted_application.latest_submission_version.id
          end
      payload = version["revision_requests"].first
      expect(version["revision_requests"].length).to eq(1)
      expect(payload["title"]).to eq("Site photos")
      expect(payload["revision_reference_documents"].length).to eq(2)
      expect(version["jurisdiction_note"]).to eq(
        "<p>Please see the attached examples.</p>"
      )
      expect(
        submitted_application
          .latest_submission_version
          .notes
          .jurisdiction_message
          .first
          .published_at
      ).to be_present
      expect(
        json_response.dig(
          "data",
          "all_submission_version_completed_supporting_documents"
        )
      ).to eq([])
    end
  end

  describe "PATCH /api/permit_applications/:id while revisions are requested" do
    let(:revision_application) do
      create(
        :permit_application,
        :revisions_requested,
        submitter: submitter,
        permit_project: permit_project,
        template_version: template_version,
        jurisdiction: jurisdiction
      )
    end

    it "saves a field response for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      patch "/api/permit_applications/#{revision_application.id}",
            params: {
              permit_application: {
                nickname: "Field response"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(revision_application.reload.nickname).to eq("Field response")
      expect(revision_application).to be_revisions_requested
    end

    it "forbids a Limited member from responding to a field revision" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      patch "/api/permit_applications/#{revision_application.id}",
            params: {
              permit_application: {
                nickname: "Nope"
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
      expect(revision_application.reload.nickname).not_to eq("Nope")
    end
  end

  describe "PATCH /api/permit_applications/:id/upload_supporting_document fulfillment" do
    let(:revision_application) do
      create(
        :permit_application,
        :revisions_requested,
        submitter: submitter,
        template_version: template_version,
        jurisdiction: jurisdiction
      )
    end
    let(:document_request) do
      create(
        :supporting_document_revision_request,
        submission_version: revision_application.latest_submission_version
      )
    end

    before do
      allow(PromoteJob).to receive(:perform_async)
      allow(VirusScanService).to receive(:new).and_return(
        instance_double(VirusScanService, scan!: true)
      )
      create(:revision_reference_document, revision_request: document_request)
    end

    def upload_fulfillment(revision_request_id, files: [cached_file_data])
      patch "/api/permit_applications/#{revision_application.id}/upload_supporting_document",
            params: {
              permit_application: {
                supporting_documents_attributes:
                  files.map { |file| { revision_request_id:, file: } }
              }
            },
            headers: headers,
            as: :json
    end

    it "saves fulfillment files on the request and includes them in the package" do
      upload_fulfillment(
        document_request.id,
        files: [cached_file_data, cached_file_data]
      )

      expect(response).to have_http_status(:ok)
      documents = document_request.supporting_documents.reload
      expect(documents.size).to eq(2)
      expect(documents.map(&:submission_version_id)).to all(be_nil)
      expect(documents.map(&:data_key)).to all(
        start_with("revision_fulfillment_#{document_request.id}_")
      )
      expect(documents.map(&:data_key).uniq.size).to eq(2)
      expect(
        revision_application.all_submission_version_completed_supporting_documents.map(
          &:id
        )
      ).to match_array(documents.map(&:id))

      version =
        json_response
          .dig("data", "submission_versions")
          &.find do |sv|
            sv["id"] == revision_application.latest_submission_version.id
          end
      payload =
        version["revision_requests"].find do |item|
          item["id"] == document_request.id
        end
      expect(payload["supporting_documents"].length).to eq(2)
      expect(payload["revision_reference_documents"].length).to eq(1)
    end

    it "rejects a destroy for a file that is not on the request" do
      other_document =
        create(:supporting_document, permit_application: revision_application)

      patch "/api/permit_applications/#{revision_application.id}/upload_supporting_document",
            params: {
              permit_application: {
                supporting_documents_attributes: [
                  {
                    id: other_document.id,
                    _destroy: true,
                    revision_request_id: document_request.id
                  }
                ]
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:bad_request)
      expect(other_document.reload).to be_persisted
    end

    it "forbids an unrelated submitter" do
      sign_in other_user

      upload_fulfillment(document_request.id)

      expect(response).to have_http_status(:forbidden)
      expect(document_request.supporting_documents).to be_empty
    end

    it "uploads a fulfillment for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: revision_application.permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      upload_fulfillment(document_request.id)

      expect(response).to have_http_status(:ok)
      expect(document_request.supporting_documents.reload.size).to eq(1)
    end

    it "forbids a Limited member from uploading a fulfillment" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: revision_application.permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      upload_fulfillment(document_request.id)

      expect(response).to have_http_status(:forbidden)
      expect(document_request.supporting_documents.reload).to be_empty
    end

    it "rejects a field revision id" do
      field_request =
        revision_application
          .latest_submission_version
          .revision_requests
          .find_by!(type: "FieldRevisionRequest")

      upload_fulfillment(field_request.id)

      expect(response).to have_http_status(:bad_request)
      expect(
        SupportingDocument.where(revision_request_id: field_request.id)
      ).to be_empty
    end

    it "forbids a reviewer" do
      sign_in create(:user, :reviewer, jurisdiction: jurisdiction)

      upload_fulfillment(document_request.id)

      expect(response).to have_http_status(:forbidden)
      expect(document_request.supporting_documents).to be_empty
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      upload_fulfillment(document_request.id)

      expect(response).to have_http_status(:forbidden)
      expect(document_request.supporting_documents).to be_empty
    end

    it "stays draft-only when no revision request id is sent" do
      submitted_application =
        create(
          :permit_application,
          :newly_submitted,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction
        )

      patch "/api/permit_applications/#{submitted_application.id}/upload_supporting_document",
            params: {
              permit_application: {
                supporting_documents_attributes: [
                  { data_key: "RB123", file: cached_file_data }
                ]
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "PATCH /api/permit_applications/:id/update_version" do
    before do
      allow(TemplateVersioningService).to receive(
        :update_draft_permit_with_new_template_version
      ).and_return(true)
    end

    it "updates the template version for drafts" do
      patch "/api/permit_applications/#{permit_application.id}/update_version",
            headers: headers

      expect(response).to have_http_status(:ok)
    end

    it "updates the template version for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      patch "/api/permit_applications/#{permit_application.id}/update_version",
            headers: headers

      expect(response).to have_http_status(:ok)
    end

    it "forbids a Limited member from updating the template version" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      patch "/api/permit_applications/#{permit_application.id}/update_version",
            headers: headers

      expect(response).to have_http_status(:forbidden)
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      template_version_id = permit_application.template_version_id
      sign_in outsider

      patch "/api/permit_applications/#{permit_application.id}/update_version",
            headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload.template_version_id).to eq(
        template_version_id
      )
      expect(TemplateVersioningService).not_to have_received(
        :update_draft_permit_with_new_template_version
      )
    end
  end

  describe "POST /api/permit_applications/:id/revision_requests/finalize" do
    let(:reviewer) { create(:user, :reviewer, jurisdiction: jurisdiction) }
    let(:submitted_application) do
      create(
        :permit_application,
        :newly_submitted,
        submitter: submitter,
        template_version: template_version,
        jurisdiction: jurisdiction
      )
    end

    it "finalizes revision requests for review staff" do
      sign_in reviewer
      allow_any_instance_of(PermitApplication).to receive(
        :finalize_revision_requests!
      ).and_return(true)

      post "/api/permit_applications/#{submitted_application.id}/revision_requests/finalize",
           headers: headers

      expect(response).to have_http_status(:ok)
    end

    it "returns 422 when the package is empty" do
      sign_in reviewer

      post "/api/permit_applications/#{submitted_application.id}/revision_requests/finalize",
           headers: headers

      expect(response).to have_http_status(:unprocessable_content)
    end

    it "finalizes a package that only has a document request" do
      sign_in reviewer
      create(
        :supporting_document_revision_request,
        submission_version: submitted_application.latest_submission_version
      )
      allow(NotificationService).to receive(
        :publish_application_revisions_request_event
      )

      post "/api/permit_applications/#{submitted_application.id}/revision_requests/finalize",
           headers: headers

      expect(response).to have_http_status(:ok)
      expect(submitted_application.reload).to be_revisions_requested
    end
  end

  describe "POST /api/permit_applications/:id/permit_block_status" do
    it "creates or updates permit block status for review staff" do
      reviewer = create(:user, :reviewer, jurisdiction: jurisdiction)
      submitted_application =
        create(
          :permit_application,
          :newly_submitted,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction
        )
      sign_in reviewer
      allow(WebsocketBroadcaster).to receive(:push_update_to_relevant_users)
      allow(NotificationService).to receive(
        :publish_permit_block_status_ready_event
      )

      post "/api/permit_applications/#{submitted_application.id}/permit_block_status",
           params: {
             requirement_block_id: TestConstants::REQUIREMENT_BLOCK_IDS.first,
             status: "ready"
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "status")).to eq("ready")
      expect(json_response.dig("data", "collaboration_type")).to eq("review")
    end

    it "lets a member set the submission status on a draft" do
      allow(WebsocketBroadcaster).to receive(:push_update_to_relevant_users)

      post "/api/permit_applications/#{permit_application.id}/permit_block_status",
           params: {
             requirement_block_id: TestConstants::REQUIREMENT_BLOCK_IDS.first,
             status: "in_progress",
             collaboration_type: "submission"
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "status")).to eq("in_progress")
      expect(json_response.dig("data", "collaboration_type")).to eq(
        "submission"
      )
    end
  end

  describe "GET /api/permit_applications/download_application_metrics_csv" do
    let(:super_admin) { create(:user, :super_admin) }

    it "returns csv data for super admins" do
      sign_in super_admin
      allow(PermitApplicationExportService).to receive_message_chain(
        :new,
        :application_metrics_csv
      ).and_return("csv-data")

      get "/api/permit_applications/download_application_metrics_csv",
          headers: headers

      expect(response).to have_http_status(:ok)
      expect(response.content_type).to include("text/csv")
    end
  end

  describe "POST /api/permit_applications/:id/retrigger_submission_webhook" do
    let(:reviewer) do
      create(:user, :review_manager, jurisdiction: jurisdiction)
    end
    let(:submitted_application) do
      create(
        :permit_application,
        :newly_submitted,
        submitter: submitter,
        template_version: template_version,
        jurisdiction: jurisdiction
      )
    end

    it "retries the submission webhook for review staff" do
      sign_in reviewer
      allow_any_instance_of(PermitApplication).to receive(
        :send_submitted_webhook
      )

      post "/api/permit_applications/#{submitted_application.id}/retrigger_submission_webhook",
           headers: headers

      expect(response).to have_http_status(:ok)
    end
  end

  describe "POST /api/permit_applications/:id/permit_collaborations" do
    it "creates a permit collaboration via the service" do
      reviewer = create(:user, :reviewer, jurisdiction: jurisdiction)
      submitted_application =
        create(
          :permit_application,
          :newly_submitted,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction
        )
      collaborator = jurisdiction.collaborators.find_by!(user: reviewer)
      permit_collaboration =
        create(
          :permit_collaboration,
          permit_application: submitted_application,
          collaborator: collaborator
        )
      service =
        instance_double(PermitCollaboration::CollaborationManagementService)

      allow(PermitCollaboration::CollaborationManagementService).to receive(
        :new
      ).and_return(service)
      allow(service).to receive(:assign_collaborator!) do |**kwargs|
        kwargs[:authorize_collaboration]&.call(permit_collaboration)
        permit_collaboration
      end
      sign_in reviewer

      post "/api/permit_applications/#{submitted_application.id}/permit_collaborations",
           params: {
             permit_collaboration: {
               collaborator_id: collaborator.id,
               collaborator_type: "delegatee"
             }
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response.dig("data", "id")).to eq(permit_collaboration.id)
    end
  end

  describe "DELETE /api/permit_applications/:id/permit_collaborations/remove_collaborator_collaborations" do
    it "removes collaborator collaborations" do
      reviewer = create(:user, :reviewer, jurisdiction: jurisdiction)
      submitted_application =
        create(
          :permit_application,
          :newly_submitted,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction
        )
      collaborator = jurisdiction.collaborators.find_by!(user: reviewer)
      permit_collaboration =
        create(
          :permit_collaboration,
          permit_application: submitted_application,
          collaborator: collaborator
        )
      sign_in reviewer

      delete "/api/permit_applications/#{submitted_application.id}/permit_collaborations/remove_collaborator_collaborations",
             params: {
               collaborator_id: collaborator.id,
               collaborator_type: permit_collaboration.collaborator_type
             },
             headers: headers,
             as: :json

      expect(response).to have_http_status(:ok)
      expect(permit_collaboration.reload.discarded?).to be(true)
    end
  end
  describe "PATCH /api/permit_applications/:id/upload_supporting_document" do
    before do
      allow(PromoteJob).to receive(:perform_async)
      allow(VirusScanService).to receive(:new).and_return(
        instance_double(VirusScanService, scan!: true)
      )
    end

    it "uploads supporting documents and enqueues promotion" do
      patch "/api/permit_applications/#{permit_application.id}/upload_supporting_document",
            params: {
              permit_application: {
                supporting_documents_attributes: [
                  { data_key: "RB123", file: cached_file_data }
                ]
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response["data"]).to be_an(Array)
      expect(PromoteJob).to have_received(:perform_async)
    end

    it "uploads a supporting document for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member

      patch "/api/permit_applications/#{permit_application.id}/upload_supporting_document",
            params: {
              permit_application: {
                supporting_documents_attributes: [
                  { data_key: "RB123", file: cached_file_data }
                ]
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(json_response["data"]).to be_an(Array)
    end

    it "forbids a Limited member from uploading a supporting document" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      patch "/api/permit_applications/#{permit_application.id}/upload_supporting_document",
            params: {
              permit_application: {
                supporting_documents_attributes: [
                  { data_key: "RB123", file: cached_file_data }
                ]
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.supporting_documents).to be_empty
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      patch "/api/permit_applications/#{permit_application.id}/upload_supporting_document",
            params: {
              permit_application: {
                supporting_documents_attributes: [
                  { data_key: "RB123", file: cached_file_data }
                ]
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.supporting_documents).to be_empty
    end
  end

  describe "POST /api/permit_applications/:id/generate_missing_pdfs" do
    it "enqueues generation and identifies historical reports that cannot be recreated" do
      version =
        create(:submission_version, permit_application: permit_application)
      allow(ZipfileJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/generate_missing_pdfs",
           headers: headers

      expect(response).to have_http_status(:ok)
      expect(
        JSON.parse(response.body).dig("data", "report_generation_issues")
      ).to contain_exactly(
        include(
          "submission_version_id" => version.id,
          "key" => "permit_application_pdf_#{version.id}",
          "reason" => PrintReports::Snapshot::UNAVAILABLE
        )
      )
      expect(response.body).not_to include("report_snapshot")
      expect(ZipfileJob).to have_received(:perform_async).with(
        permit_application.id
      )
    end

    it "enqueues generation for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member
      allow(ZipfileJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/generate_missing_pdfs",
           headers: headers

      expect(response).to have_http_status(:ok)
      expect(ZipfileJob).to have_received(:perform_async).with(
        permit_application.id
      )
    end

    it "forbids a Limited member from generating the application zip" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member
      allow(ZipfileJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/generate_missing_pdfs",
           headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(ZipfileJob).not_to have_received(:perform_async)
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider
      allow(ZipfileJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/generate_missing_pdfs",
           headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(ZipfileJob).not_to have_received(:perform_async)
    end
  end

  describe "POST /api/permit_applications/:id/download_supporting_documents_zip" do
    let(:document_ids) { %w[doc-1 doc-2] }

    it "enqueues a selective zip job and returns a request_id" do
      allow(SupportingDocumentsZipDownloadJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/download_supporting_documents_zip",
           params: {
             supporting_document_ids: document_ids
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:accepted)
      request_id = json_response.dig("data", "request_id")
      expect(request_id).to be_present
      expect(SupportingDocumentsZipDownloadJob).to have_received(
        :perform_async
      ).with(permit_application.id, document_ids, request_id, submitter.id)
    end

    it "forbids users who cannot download" do
      sign_in other_user
      allow(SupportingDocumentsZipDownloadJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/download_supporting_documents_zip",
           params: {
             supporting_document_ids: document_ids
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(SupportingDocumentsZipDownloadJob).not_to have_received(
        :perform_async
      )
    end

    it "enqueues a selective zip for an Expanded member" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :expanded
      )
      sign_in member
      allow(SupportingDocumentsZipDownloadJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/download_supporting_documents_zip",
           params: {
             supporting_document_ids: document_ids
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:accepted)
      expect(SupportingDocumentsZipDownloadJob).to have_received(:perform_async)
    end

    it "forbids a Limited member from downloading the supporting-document zip" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member
      allow(SupportingDocumentsZipDownloadJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/download_supporting_documents_zip",
           params: {
             supporting_document_ids: document_ids
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(SupportingDocumentsZipDownloadJob).not_to have_received(
        :perform_async
      )
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider
      allow(SupportingDocumentsZipDownloadJob).to receive(:perform_async)

      post "/api/permit_applications/#{permit_application.id}/download_supporting_documents_zip",
           params: {
             supporting_document_ids: document_ids
           },
           headers: headers,
           as: :json

      expect(response).to have_http_status(:forbidden)
      expect(SupportingDocumentsZipDownloadJob).not_to have_received(
        :perform_async
      )
    end
  end

  describe "DELETE /api/permit_applications/:id" do
    it "archives a draft for a Limited member who created it" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      own =
        create(
          :permit_application,
          submitter: member,
          created_by: member,
          permit_project: permit_project,
          template_version: template_version,
          jurisdiction: jurisdiction
        )
      sign_in member

      delete "/api/permit_applications/#{own.id}", headers: headers

      expect(response).to have_http_status(:ok)
      expect(own.reload).to be_discarded
    end

    it "forbids a Limited member from archiving someone else's draft" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      sign_in member

      delete "/api/permit_applications/#{permit_application.id}",
             headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload).not_to be_discarded
    end

    it "forbids archiving a submitted application" do
      submitted =
        create(
          :permit_application,
          :newly_submitted,
          submitter: submitter,
          permit_project: permit_project,
          template_version: template_version,
          jurisdiction: jurisdiction
        )

      delete "/api/permit_applications/#{submitted.id}", headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(submitted.reload).not_to be_discarded
    end

    it "denies a Full member of a different project" do
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      delete "/api/permit_applications/#{permit_application.id}",
             headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload).not_to be_discarded
    end
  end

  describe "POST /api/permit_applications/:id/restore" do
    it "restores a draft for the Limited member who created it" do
      member = create(:user, :submitter)
      create(
        :project_membership,
        permit_project: permit_project,
        user: member,
        access: :limited
      )
      own =
        create(
          :permit_application,
          submitter: member,
          created_by: member,
          permit_project: permit_project,
          template_version: template_version,
          jurisdiction: jurisdiction
        )
      own.discard
      sign_in member

      post "/api/permit_applications/#{own.id}/restore", headers: headers

      expect(response).to have_http_status(:ok)
      expect(own.reload).not_to be_discarded
    end

    it "denies a Full member of a different project" do
      permit_application.discard
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      post "/api/permit_applications/#{permit_application.id}/restore",
           headers: headers

      expect(response).to have_http_status(:forbidden)
      expect(permit_application.reload).to be_discarded
    end
  end

  describe "PATCH /api/permit_applications/:id/submitter_note" do
    it "denies a Full member of a different project" do
      revision_application =
        create(
          :permit_application,
          :revisions_requested,
          submitter: submitter,
          template_version: template_version,
          jurisdiction: jurisdiction
        )
      outsider, _other_application = full_member_of_another_project
      sign_in outsider

      expect {
        patch "/api/permit_applications/#{revision_application.id}/submitter_note",
              params: {
                permit_application: {
                  submitter_note: "Nope"
                }
              },
              headers: headers,
              as: :json
      }.not_to change(Note, :count)

      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "PATCH /api/permit_applications/:id/submitter" do
    it "lets Full set the submitter and refuses a block grant" do
      project = create(:permit_project, owner: submitter)
      application =
        create(
          :permit_application,
          permit_project: project,
          submitter: submitter,
          jurisdiction: project.jurisdiction
        )
      member =
        create(
          :project_membership,
          permit_project: project,
          user: create(:user, :submitter),
          access: :limited
        )

      sign_in submitter
      patch "/api/permit_applications/#{application.id}/submitter",
            params: {
              permit_application: {
                submitter_membership_id: member.id
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(application.reload.submitter_membership).to eq(member)
      expect(application.submitter).to eq(member.user)

      create(
        :project_grant,
        project_membership: member,
        permit_application: application,
        requirement_block_id: SecureRandom.uuid
      )
      sign_in member.user
      patch "/api/permit_applications/#{application.id}/submitter",
            params: {
              permit_application: {
                submitter_membership_id:
                  project.project_memberships.find_by!(user: submitter).id
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:forbidden)
      expect(application.reload.submitter_membership).to eq(member)
      expect(application.submitter).to eq(member.user)

      sign_in submitter
      patch "/api/permit_applications/#{application.id}/submitter",
            params: {
              permit_application: {
                submitter_membership_id: nil
              }
            },
            headers: headers,
            as: :json

      expect(response).to have_http_status(:ok)
      expect(application.reload.submitter_membership_id).to be_nil
      expect(application).not_to be_orphaned
    end
  end
end
