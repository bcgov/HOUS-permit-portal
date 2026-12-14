require "rails_helper"

RSpec.describe PermitApplication, type: :model do
  include ActiveSupport::Testing::TimeHelpers

  describe "submitter membership" do
    it "stores the submitter's membership and leaves it when the primary changes" do
      project = create(:permit_project)
      owner_membership =
        project.project_memberships.find_by!(user: project.owner)
      application =
        create(
          :permit_application,
          permit_project: project,
          submitter: project.owner,
          jurisdiction: project.jurisdiction
        )

      expect(application.submitter_membership).to eq(owner_membership)

      replacement =
        create(
          :project_membership,
          permit_project: project,
          user: create(:user, :submitter)
        )
      replacement.update!(
        contact_designation: :primary,
        project_contact_email: "replacement@example.com"
      )

      expect(application.reload.submitter_membership).to eq(owner_membership)
      expect(application.submitter).to eq(project.owner)

      later =
        create(
          :permit_application,
          permit_project: project,
          submitter: project.owner,
          jurisdiction: project.jurisdiction
        )
      expect(later.submitter_membership).to eq(owner_membership)
      expect(later.submitter).to eq(project.owner)
    end

    it "stores the membership of the chosen submitter" do
      project = create(:permit_project)
      application =
        create(
          :permit_application,
          permit_project: project,
          submitter: project.owner,
          jurisdiction: project.jurisdiction
        )
      member =
        create(
          :project_membership,
          permit_project: project,
          user: create(:user, :submitter),
          access: :limited
        )

      application.update!(submitter: member.user)

      expect(application.reload.submitter).to eq(member.user)
      expect(application.submitter_membership).to eq(member)
    end

    it "rejects a submitter who is not a member" do
      project = create(:permit_project)
      application =
        build(
          :permit_application,
          permit_project: project,
          submitter: create(:user, :submitter),
          jurisdiction: project.jurisdiction,
          ensure_submitter_membership: false
        )

      expect(application).not_to be_valid
      expect(application.errors[:submitter]).to be_present
    end
  end

  describe "submitter membership" do
    it "stores the acting member as the submitter" do
      project = create(:permit_project)
      member =
        create(
          :project_membership,
          permit_project: project,
          user: create(:user, :submitter),
          access: :limited
        )
      application =
        build(
          :permit_application,
          permit_project: project,
          jurisdiction: project.jurisdiction
        )
      application.assign_creation_actors(member.user)
      application.save!

      expect(application.created_by).to eq(member.user)
      expect(application.submitter_membership).to eq(member)
      expect(application.submitter_id).to eq(member.user_id)
    end

    it "stores the primary contact when the creator is not a member" do
      project = create(:permit_project)
      application =
        build(
          :permit_application,
          permit_project: project,
          jurisdiction: project.jurisdiction
        )
      application.assign_creation_actors(create(:user, :reviewer))
      application.save!

      primary =
        project.project_memberships.find_by!(contact_designation: :primary)
      expect(application.created_by).to eq(project.jurisdiction)
      expect(application.submitter_membership).to eq(primary)
    end

    it "clears the submitter when the member is removed and leaves the application" do
      project = create(:permit_project)
      member =
        create(
          :project_membership,
          permit_project: project,
          user: create(:user, :submitter),
          access: :limited
        )
      submitted =
        create(
          :permit_application,
          :newly_submitted,
          permit_project: project,
          submitter: member.user,
          jurisdiction: project.jurisdiction
        )
      draft =
        create(
          :permit_application,
          permit_project: project,
          submitter: member.user,
          jurisdiction: project.jurisdiction
        )

      member.destroy!

      submitted.reload
      draft.reload
      expect(submitted.submitter_membership_id).to be_nil
      expect(submitted.orphaned_at).to be_nil
      expect(submitted.discarded_at).to be_nil
      expect(submitted).not_to be_orphaned
      expect(submitted.submitter).to be_nil
      expect(draft.submitter_membership_id).to be_nil
      expect(draft.orphaned_at).to be_nil
      expect(draft).not_to be_orphaned
    end
  end

  describe "#notifiable_users" do
    it "stops notifying the draft contact when cleared" do
      draft = create(:permit_application)
      expect(draft.notifiable_users.pluck(:id)).to eq([draft.submitter_id])

      draft.update!(submitter_membership: nil)
      expect(draft.notifiable_users.pluck(:id)).to be_empty
    end

    it "keeps reviewers when a submitted application has no contact" do
      application = create(:permit_application, :newly_submitted)
      reviewer =
        create(:user, :reviewer, jurisdiction: application.jurisdiction)
      application.update!(submitter_membership: nil)

      expect(application.notifiable_users.pluck(:id)).to eq([reviewer.id])
    end

    it "excludes a display-only submitter snapshot" do
      draft = create(:permit_application)
      draft.remember_user!
      draft.update!(submitter_membership: nil)

      expect(draft.notifiable_users.pluck(:id)).to be_empty
    end
  end

  describe "associations" do
    subject { build_stubbed(:permit_application) }

    it do
      should belong_to(:submitter_membership).class_name(
               "ProjectMembership"
             ).optional
    end
    it { should belong_to(:permit_project) }
  end

  describe "enums" do
    subject { build_stubbed(:permit_application) }

    it do
      should define_enum_for(:status).with_values(
               new_draft: 0,
               newly_submitted: 1,
               in_review: 2,
               revisions_requested: 3,
               resubmitted: 4,
               approved: 5,
               issued: 6,
               withdrawn: 7
             )
    end
  end

  describe "#requires_project_meeting?" do
    let(:jurisdiction) { create(:sub_district) }
    let(:template_version) { create(:template_version) }
    let(:permit_application) do
      create(
        :permit_application,
        jurisdiction: jurisdiction,
        template_version: template_version
      )
    end

    it "returns true when its jurisdiction customization requires a project meeting" do
      create(
        :jurisdiction_template_version_customization,
        jurisdiction: jurisdiction,
        template_version: template_version,
        requires_project_meeting: true
      )

      expect(permit_application.requires_project_meeting?).to be(true)
    end

    it "returns false when the customization is for a different template" do
      create(
        :jurisdiction_template_version_customization,
        jurisdiction: jurisdiction,
        requires_project_meeting: true
      )

      expect(permit_application.requires_project_meeting?).to be(false)
    end
  end

  describe "published electives" do
    let(:jurisdiction) { create(:sub_district) }
    let(:template_version) { create(:template_version) }
    let(:field_id) { SecureRandom.uuid }

    def elective_customizations(enabled_ids: [field_id], optional_ids: [])
      {
        "requirement_block_changes" => {
          "block-1" => {
            "enabled_elective_field_ids" => enabled_ids,
            "optional_elective_field_ids" => optional_ids,
            "enabled_elective_field_reasons" =>
              enabled_ids.index_with { "bylaw" }
          }
        }
      }
    end

    it "highlights a newly enabled elective until it is acknowledged" do
      application =
        create(
          :permit_application,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      create(
        :jurisdiction_template_version_customization,
        jurisdiction: jurisdiction,
        template_version: template_version,
        customizations: elective_customizations
      )

      expect(application.unseen_elective_field_ids).to eq([field_id])

      application.acknowledge_published_electives!(
        application.unseen_customization_change_id
      )
      application.reload
      expect(application.unseen_elective_field_ids).to eq([])
    end

    it "highlights an elective whose optional flag flipped" do
      customization =
        create(
          :jurisdiction_template_version_customization,
          jurisdiction: jurisdiction,
          template_version: template_version,
          customizations: elective_customizations
        )
      application =
        create(
          :permit_application,
          jurisdiction: jurisdiction,
          template_version: template_version
        )

      expect(application.unseen_elective_field_ids).to eq([])

      customization.update!(
        customizations: elective_customizations(optional_ids: [field_id])
      )

      expect(application.reload.unseen_elective_field_ids).to eq([field_id])
    end

    it "keeps every publish since the draft was created until the latest is acknowledged" do
      second_id = SecureRandom.uuid
      application =
        create(
          :permit_application,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      customization =
        create(
          :jurisdiction_template_version_customization,
          jurisdiction: jurisdiction,
          template_version: template_version,
          customizations: elective_customizations
        )

      expect(application.unseen_elective_field_ids).to eq([field_id])

      customization.update!(
        customizations:
          elective_customizations(enabled_ids: [field_id, second_id])
      )

      expect(application.reload.unseen_elective_field_ids).to match_array(
        [field_id, second_id]
      )

      application.acknowledge_published_electives!(
        application.unseen_customization_change_id
      )
      expect(application.reload.unseen_elective_field_ids).to eq([])
    end

    it "does not hide a same-timestamp change when another one is acknowledged" do
      lower_field_id = SecureRandom.uuid
      higher_field_id = SecureRandom.uuid
      published_at = Time.zone.parse("2026-01-15 12:00:00")
      application =
        create(
          :permit_application,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      customization =
        create(
          :jurisdiction_template_version_customization,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      customization.update_column(
        :customizations,
        elective_customizations(enabled_ids: [lower_field_id, higher_field_id])
      )
      customization.customization_changes.create!(
        id: "11111111-1111-4111-8111-111111111111",
        created_at: published_at,
        updated_at: published_at,
        enabled_components: [{ "id" => lower_field_id }],
        disabled_components: [],
        optional_components: []
      )
      customization.customization_changes.create!(
        id: "22222222-2222-4222-8222-222222222222",
        created_at: published_at,
        updated_at: published_at,
        enabled_components: [{ "id" => higher_field_id }],
        disabled_components: [],
        optional_components: []
      )

      application.acknowledge_published_electives!(
        "11111111-1111-4111-8111-111111111111"
      )

      expect(application.reload.unseen_elective_field_ids).to eq(
        [higher_field_id]
      )
    end

    it "acknowledges the loaded change id and leaves a newer publish unseen" do
      second_id = SecureRandom.uuid
      application =
        create(
          :permit_application,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      customization =
        create(
          :jurisdiction_template_version_customization,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      customization.update!(customizations: elective_customizations)
      loaded_id = application.reload.unseen_customization_change_id

      customization.update!(
        customizations:
          elective_customizations(enabled_ids: [field_id, second_id])
      )

      application.acknowledge_published_electives!(loaded_id)

      expect(application.reload.acknowledged_customization_change_id).to eq(
        loaded_id
      )
      expect(application.unseen_elective_field_ids).to eq([second_id])
    end

    it "does not highlight electives that were already published when the draft was created" do
      create(
        :jurisdiction_template_version_customization,
        jurisdiction: jurisdiction,
        template_version: template_version,
        customizations: elective_customizations
      )
      application =
        create(
          :permit_application,
          jurisdiction: jurisdiction,
          template_version: template_version
        )

      expect(application.unseen_elective_field_ids).to eq([])
    end

    it "does not highlight an elective that was turned off" do
      application =
        create(
          :permit_application,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      customization =
        create(
          :jurisdiction_template_version_customization,
          jurisdiction: jurisdiction,
          template_version: template_version,
          customizations: elective_customizations
        )
      customization.update!(
        customizations: {
          "requirement_block_changes" => {
            "block-1" => {
              "enabled_elective_field_ids" => [],
              "optional_elective_field_ids" => []
            }
          }
        }
      )

      expect(application.reload.unseen_elective_field_ids).to eq([])
      removed_ids =
        CustomizationChange.all.flat_map do |change|
          change.disabled_components.map { |component| component["id"] }
        end
      expect(removed_ids).to eq([field_id])
    end
  end

  describe "Scopes" do
    # Create sandboxed and non-sandboxed permit applications
    let!(:jurisdiction) { create(:sub_district) }
    let!(:sandbox) { jurisdiction.sandboxes.published.first }
    let!(:sandboxed_application) do
      create(:permit_application, sandbox: sandbox, jurisdiction: jurisdiction)
    end
    let!(:live_application) do
      create(:permit_application, jurisdiction: jurisdiction)
    end

    describe ".all" do
      it "returns only non-sandboxed permit applications due to live scope" do
        expect(PermitApplication.live).to include(live_application)
        expect(PermitApplication.live).not_to include(sandboxed_application)
      end
    end

    describe ".sandboxed" do
      it "returns only sandboxed permit applications" do
        expect(PermitApplication.sandboxed).to include(sandboxed_application)
        expect(PermitApplication.sandboxed).not_to include(live_application)
      end
    end

    describe ".live" do
      it "returns only non-sandboxed permit applications" do
        expect(PermitApplication.live).to include(live_application)
        expect(PermitApplication.live).not_to include(sandboxed_application)
      end
    end

    describe "Default Scope" do
      it "includes all permit applications" do
        expect(PermitApplication.all).to include(sandboxed_application)
        expect(PermitApplication.all).to include(live_application)
      end
    end
  end

  describe "step_code_stage" do
    it "allows nil and StepCode::STAGES values" do
      permit_application = create(:permit_application, step_code_stage: nil)
      expect(permit_application).to be_valid

      permit_application.step_code_stage = "pre_construction"
      expect(permit_application).to be_valid

      permit_application.step_code_stage = "not_a_stage"
      expect(permit_application).not_to be_valid
      expect(permit_application.errors[:step_code_stage]).to be_present
    end

    describe "#step_code_checklist and #step_code_complete?" do
      it "resolves the checklist for the permit-pinned stage, not StepCode.current_stage" do
        permit_application = create(:permit_application)
        step_code =
          create(:part_3_step_code, permit_application: permit_application)
        pre_construction = step_code.pre_construction_checklist
        pre_construction.update!(
          status: :complete,
          section_completion_status:
            Part3StepCode::Checklist.fully_complete_section_completion_status
        )
        create(:part_3_checklist, step_code: step_code, stage: :as_built)
        step_code.update!(current_stage: "as_built")
        permit_application.update!(step_code_stage: "pre_construction")

        expect(permit_application.step_code_checklist).to eq(pre_construction)
        expect(permit_application.step_code_complete?).to be(true)
        expect(step_code.complete?).to be(false)
      end

      it "falls back to current_checklist when step_code_stage is nil" do
        permit_application = create(:permit_application, step_code_stage: nil)
        step_code =
          create(:part_3_step_code, permit_application: permit_application)
        as_built =
          create(:part_3_checklist, step_code: step_code, stage: :as_built)
        step_code.update!(current_stage: "as_built")
        permit_application.reload

        # Attach callback may have set step_code_stage; clear it for this case.
        permit_application.update_column(:step_code_stage, nil)

        expect(permit_application.step_code_checklist).to eq(as_built)
      end
    end

    describe "#ensure_step_code_stage!" do
      it "sets step_code_stage from the Step Code when blank" do
        permit_application = create(:permit_application, step_code_stage: nil)
        step_code =
          create(
            :part_3_step_code,
            permit_application: nil,
            current_stage: "mid_construction"
          )

        step_code.update!(permit_application: permit_application)

        expect(permit_application.reload.step_code_stage).to eq(
          "mid_construction"
        )
      end

      it "does not overwrite an existing pin" do
        permit_application =
          create(:permit_application, step_code_stage: "pre_construction")
        step_code =
          create(
            :part_3_step_code,
            permit_application: nil,
            current_stage: "as_built"
          )

        step_code.update!(permit_application: permit_application)

        expect(permit_application.reload.step_code_stage).to eq(
          "pre_construction"
        )
      end
    end

    describe "submission snapshot" do
      def submission_data_with_method(method)
        {
          "data" => {
            "sectionabc" => {
              "formSubmissionDataRSTsectionabc|RBxyz|energy_step_code_method" =>
                method
            }
          }
        }
      end

      it "snapshots the permit-pinned checklist when method is the digital tool" do
        permit_application = create(:permit_application)
        step_code =
          create(:part_3_step_code, permit_application: permit_application)
        pre_construction = step_code.pre_construction_checklist
        create(:part_3_checklist, step_code: step_code, stage: :as_built)
        step_code.update!(current_stage: "as_built")
        permit_application.update!(
          step_code_stage: "pre_construction",
          submission_data: submission_data_with_method("tool")
        )

        allow(permit_application).to receive(
          :zip_and_upload_supporting_documents
        )
        allow(permit_application).to receive(:send_submit_notifications)
        permit_application.template_version.update!(
          form_json: {
            "components" => []
          }
        )

        permit_application.send(:handle_submission)

        snapshot =
          permit_application.submission_versions.last.step_code_checklist_json
        expect(snapshot["id"]).to eq(pre_construction.id)
        expect(snapshot["stage"]).to eq("pre_construction")
      end

      it "does not snapshot the checklist when method is file upload" do
        permit_application = create(:permit_application)
        create(:part_3_step_code, permit_application: permit_application)
        permit_application.update!(
          submission_data: submission_data_with_method("file")
        )

        allow(permit_application).to receive(
          :zip_and_upload_supporting_documents
        )
        allow(permit_application).to receive(:send_submit_notifications)
        permit_application.template_version.update!(
          form_json: {
            "components" => []
          }
        )

        permit_application.send(:handle_submission)

        expect(
          permit_application.submission_versions.last.step_code_checklist_json
        ).to be_blank
      end
    end

    describe "#energy_step_code_method" do
      it "reads tool or file from submission data" do
        permit_application = create(:permit_application)
        permit_application.update!(
          submission_data: {
            "data" => {
              "section1" => {
                "formSubmissionDataRSTsection1|RB1|energy_step_code_method" =>
                  "tool"
              }
            }
          }
        )

        expect(permit_application.energy_step_code_method).to eq("tool")
        expect(permit_application.using_digital_energy_step_code_tool?).to be(
          true
        )
      end
    end

    describe "discarded records" do
      it "blocks status transitions including submit" do
        permit_application = create(:permit_application)
        permit_application.discard!

        expect(permit_application.allowed_manual_transitions).to eq([])
        expect { permit_application.submit! }.to raise_error(
          AASM::InvalidTransition
        )
        expect(permit_application.reload).to be_new_draft
      end
    end

    describe "#can_submit?" do
      it "is false when digital tool method is selected but step code is incomplete" do
        permit_application = create(:permit_application)
        permit_application.update!(
          submission_data: {
            "data" => {
              "section-completion-key" => {
                "signed" => true
              },
              "section1" => {
                "formSubmissionDataRSTsection1|RB1|energy_step_code_method" =>
                  "tool"
              }
            }
          }
        )
        create(:part_3_step_code, permit_application: permit_application)
        allow(permit_application).to receive(:inbox_enabled?).and_return(true)
        allow(permit_application).to receive(
          :template_version_disabled_by_jurisdiction?
        ).and_return(false)
        allow(permit_application).to receive(
          :using_current_template_version
        ).and_return(true)
        allow(permit_application).to receive(:step_code_complete?).and_return(
          false
        )

        expect(permit_application.can_submit?).to be(false)
      end
    end
  end

  describe "#issue_permit!" do
    it "records issued_at and uses it as permit_date" do
      permit_application = create(:permit_application, :newly_submitted)
      permit_application.update_columns(
        status: PermitApplication.statuses[:approved]
      )

      freeze_time do
        permit_application.issue_permit!

        expect(permit_application).to be_issued
        expect(permit_application.issued_at).to be_within(1.second).of(
          Time.current
        )
        expect(permit_application.permit_date).to eq(Time.current.to_date)
      end
    end
  end

  describe "#can_finalize_requests?" do
    let(:permit_application) { create(:permit_application, :newly_submitted) }
    let(:submission_version) { permit_application.latest_submission_version }

    it "is false with an empty package" do
      expect(permit_application.can_finalize_requests?).to be_falsey
    end

    it "is true with only a supporting document revision request" do
      create(
        :supporting_document_revision_request,
        submission_version: submission_version
      )

      expect(permit_application.can_finalize_requests?).to be true
    end
  end

  describe "block status resets" do
    def field_key(block_id, code = "name")
      "formSubmissionDataRSTsection|RB#{block_id}|#{code}"
    end

    it "sets the submitter status to draft for a block with a requested field" do
      allow(DebouncedNotificationEmailJob).to receive(:perform_in)
      allow(WebsocketBroadcaster).to receive(:push_update_to_relevant_users)
      permit_application = create(:permit_application, :newly_submitted)
      version = permit_application.latest_submission_version
      requested_block_id = SecureRandom.uuid
      untouched_block_id = SecureRandom.uuid
      create(
        :revision_request,
        submission_version: version,
        requirement_json: {
          "id" => "requirement",
          "key" => field_key(requested_block_id)
        }
      )
      create(:supporting_document_revision_request, submission_version: version)
      requested =
        create(
          :permit_block_status,
          permit_application: permit_application,
          requirement_block_id: requested_block_id,
          collaboration_type: :submission,
          status: :ready
        )
      untouched =
        create(
          :permit_block_status,
          permit_application: permit_application,
          requirement_block_id: untouched_block_id,
          collaboration_type: :submission,
          status: :in_progress
        )
      review =
        create(
          :permit_block_status,
          permit_application: permit_application,
          requirement_block_id: requested_block_id,
          collaboration_type: :review,
          status: :ready
        )
      allow(NotificationService).to receive(
        :publish_application_revisions_request_event
      )
      expect(DebouncedNotificationEmailJob).not_to receive(:perform_in)

      permit_application.finalize_revision_requests!

      expect(requested.reload).to be_draft
      expect(untouched.reload).to be_in_progress
      expect(review.reload).to be_ready
    end

    it "sets the reviewer status to draft when a field in that block changed on resubmit" do
      allow(DebouncedNotificationEmailJob).to receive(:perform_in)
      allow(WebsocketBroadcaster).to receive(:push_update_to_relevant_users)
      permit_application = create(:permit_application, :revisions_requested)
      changed_block_id = SecureRandom.uuid
      same_block_id = SecureRandom.uuid
      changed_key = field_key(changed_block_id)
      same_key = field_key(same_block_id, "email")
      permit_application.latest_submission_version.update!(
        submission_data: {
          "data" => {
            "section" => {
              changed_key => "old",
              same_key => "same"
            }
          }
        }
      )
      permit_application.update!(
        submission_data: {
          "data" => {
            "section" => {
              changed_key => "new",
              same_key => "same"
            }
          }
        }
      )
      permit_application.template_version.update!(
        form_json: {
          "components" => []
        }
      )
      changed =
        create(
          :permit_block_status,
          permit_application: permit_application,
          requirement_block_id: changed_block_id,
          collaboration_type: :review,
          status: :ready
        )
      unchanged =
        create(
          :permit_block_status,
          permit_application: permit_application,
          requirement_block_id: same_block_id,
          collaboration_type: :review,
          status: :in_progress
        )
      submission =
        create(
          :permit_block_status,
          permit_application: permit_application,
          requirement_block_id: changed_block_id,
          collaboration_type: :submission,
          status: :ready
        )
      allow(permit_application).to receive(:can_submit?).and_return(true)
      allow(permit_application).to receive(:send_submit_notifications)
      allow(ZipfileJob).to receive(:perform_async)
      expect(DebouncedNotificationEmailJob).not_to receive(:perform_in)

      permit_application.submit!

      expect(permit_application).to be_resubmitted
      expect(changed.reload).to be_draft
      expect(unchanged.reload).to be_in_progress
      expect(submission.reload).to be_ready
    end
  end
end
