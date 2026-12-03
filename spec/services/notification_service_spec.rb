require "rails_helper"

RSpec.describe NotificationService do
  def stub_simple_feed!(user_feed:)
    stub_const("SimpleFeed", Module.new)
    SimpleFeed.define_singleton_method(:user_feed) { user_feed }
    unless SimpleFeed.const_defined?("Event")
      SimpleFeed.const_set(
        "Event",
        Class.new do
          def initialize(_payload, _at)
          end
        end
      )
    end
  end

  describe ".reset_user_feed_last_read" do
    it "resets last read for a user feed" do
      activity = instance_double("SimpleFeedActivity", reset_last_read: true)
      user_feed = instance_double("UserFeed", activity: activity)
      stub_simple_feed!(user_feed: user_feed)

      described_class.reset_user_feed_last_read("u-1")

      expect(activity).to have_received(:reset_last_read)
    end
  end

  describe ".total_page_count" do
    it "uses ENV page size and rounds up" do
      allow(ENV).to receive(:[]).and_call_original
      allow(ENV).to receive(:[]).with("NOTIFICATION_FEED_PER_PAGE").and_return(
        "5"
      )

      expect(described_class.total_page_count(0)).to eq(0)
      expect(described_class.total_page_count(1)).to eq(1)
      expect(described_class.total_page_count(6)).to eq(2)
    end
  end

  describe ".user_feed_for" do
    it "returns parsed feed items with pagination meta" do
      feed_item =
        instance_double(
          "FeedItem",
          value: { message: "hello" }.to_json,
          at: Time.zone.parse("2026-01-01 10:00:00")
        )

      activity =
        instance_double(
          "SimpleFeedActivity",
          paginate: [feed_item],
          total_count: 6
        )
      user_feed = instance_double("UserFeed", activity: activity)
      stub_simple_feed!(user_feed: user_feed)
      allow(ENV).to receive(:[]).and_call_original
      allow(ENV).to receive(:[]).with("NOTIFICATION_FEED_PER_PAGE").and_return(
        "5"
      )

      result = described_class.user_feed_for("u-1", 1)

      expect(result[:feed_items].first.message).to eq("hello")
      expect(result[:feed_items].first.at).to eq(feed_item.at)
      expect(result[:total_pages]).to eq(2)
      expect(result[:feed_object]).to eq(activity)
    end
  end

  describe ".publish_to_user_feeds" do
    it "stores events and broadcasts user payloads with meta" do
      allow(Time).to receive(:now).and_return(
        Time.zone.parse("2026-01-01 10:00:00")
      )

      activity_u1 =
        instance_double(
          "SimpleFeedActivity",
          store: true,
          total_count: 3,
          unread_count: 2,
          last_read: Time.zone.parse("2026-01-01 09:00:00")
        )
      activity_u2 =
        instance_double(
          "SimpleFeedActivity",
          store: true,
          total_count: {
            "u-2" => 10
          },
          unread_count: {
            "u-2" => 1
          },
          last_read: {
            "u-2" => nil
          }
        )

      user_feed = instance_double("UserFeed")
      stub_simple_feed!(user_feed: user_feed)
      allow(user_feed).to receive(:activity).with("u-1").and_return(activity_u1)
      allow(user_feed).to receive(:activity).with("u-2").and_return(activity_u2)

      allow(WebsocketBroadcaster).to receive(:push_user_payloads)
      allow(ENV).to receive(:[]).and_call_original
      allow(ENV).to receive(:[]).with("NOTIFICATION_FEED_PER_PAGE").and_return(
        "5"
      )

      described_class.publish_to_user_feeds(
        { "u-1" => { message: "one" }, "u-2" => { message: "two" } }
      )

      expect(activity_u1).to have_received(:store)
      expect(activity_u2).to have_received(:store)
      expect(WebsocketBroadcaster).to have_received(
        :push_user_payloads
      ) do |payloads|
        expect(payloads.keys).to match_array(%w[u-1 u-2])
        expect(payloads["u-1"][:meta][:unread_count]).to eq(2)
        expect(payloads["u-2"][:meta][:total_pages]).to eq(2)
      end
    end
  end

  describe ".available_jurisdiction_ids_for" do
    it "returns nil when template is globally available" do
      template =
        instance_double("RequirementTemplate", available_globally: true)
      expect(
        described_class.send(:available_jurisdiction_ids_for, template)
      ).to be_nil
    end

    it "returns jurisdiction ids when template is not globally available" do
      assoc = double("JRTAssoc", pluck: %w[j1 j2])
      template =
        instance_double(
          "RequirementTemplate",
          available_globally: false,
          jurisdiction_requirement_templates: assoc
        )
      expect(
        described_class.send(:available_jurisdiction_ids_for, template)
      ).to eq(%w[j1 j2])
    end
  end

  describe ".publish_file_upload_failed_event" do
    it "pushes notification payloads for each determined owner" do
      preference =
        instance_double(
          "Preference",
          enable_in_app_file_upload_failed_notification: true
        )
      owners = [
        instance_double("User", id: "u1", preference: preference),
        instance_double("User", id: "u2", preference: preference)
      ]
      file_attachment = double("FileAttachment")
      allow(file_attachment).to receive(
        :upload_failed_notification_data
      ).and_return({ message: "fail" })

      allow(described_class).to receive(:determine_file_owner).and_return(
        owners
      )
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_file_upload_failed_event(
        file_attachment,
        file_name: "x.pdf"
      )

      expect(NotificationPushJob).to have_received(:perform_async) do |hash|
        expect(hash.keys).to match_array(%w[u1 u2])
      end
    end
  end

  describe ".publish_permit_block_status_ready_event" do
    it "returns early when not ready or block missing" do
      permit_block_status =
        instance_double("PermitBlockStatus", ready?: false, block_exists?: true)
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_permit_block_status_ready_event(
        permit_block_status
      )

      expect(NotificationPushJob).not_to have_received(:perform_async)
    end

    it "pushes notifications only to users with in-app preference enabled" do
      pref_on =
        instance_double(
          "Preference",
          enable_in_app_collaboration_notification: true
        )
      pref_off =
        instance_double(
          "Preference",
          enable_in_app_collaboration_notification: false
        )
      user_on = instance_double("User", id: "u1", preference: pref_on)
      user_off = instance_double("User", id: "u2", preference: pref_off)

      permit_block_status =
        instance_double(
          "PermitBlockStatus",
          ready?: true,
          block_exists?: true,
          users_to_notify_status_ready: [user_on, user_off],
          status_ready_notification_data: {
            message: "ready"
          }
        )
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_permit_block_status_ready_event(
        permit_block_status
      )

      expect(NotificationPushJob).to have_received(:perform_async).with(
        { "u1" => { message: "ready" } }
      )
    end

    it "skips users with missing preference object" do
      user_nil_pref = instance_double("User", id: "u3", preference: nil)
      permit_block_status =
        instance_double(
          "PermitBlockStatus",
          ready?: true,
          block_exists?: true,
          users_to_notify_status_ready: [user_nil_pref],
          status_ready_notification_data: {
            message: "ready"
          }
        )
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_permit_block_status_ready_event(
        permit_block_status
      )

      expect(NotificationPushJob).to have_received(:perform_async).with({})
    end
  end

  describe ".publish_step_code_report_generated_event" do
    it "returns when step_code is missing" do
      report_document = instance_double("ReportDocument", step_code: nil)
      allow(NotificationPushJob).to receive(:perform_async)
      described_class.publish_step_code_report_generated_event(report_document)
      expect(NotificationPushJob).not_to have_received(:perform_async)
    end

    it "notifies submitter (if permit application) and creator (if present)" do
      submitter = create(:user, :submitter)
      creator = create(:user, :submitter)
      pa =
        instance_double(
          "PermitApplication",
          permit_project: nil,
          application_message_recipients: [submitter]
        )
      step_code =
        instance_double(
          "StepCode",
          permit_application: pa,
          creator_id: creator.id
        )
      report_document =
        instance_double(
          "ReportDocument",
          step_code: step_code,
          report_generated_event_notification_data: {
            msg: "ok"
          }
        )
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_step_code_report_generated_event(report_document)

      expect(NotificationPushJob).to have_received(:perform_async) do |hash|
        expect(hash.keys).to match_array([submitter.id, creator.id])
      end
    end

    it "does not enqueue when there are no recipient user ids" do
      step_code =
        instance_double("StepCode", permit_application: nil, creator_id: nil)
      report_document = instance_double("ReportDocument", step_code: step_code)
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_step_code_report_generated_event(report_document)

      expect(NotificationPushJob).not_to have_received(:perform_async)
    end
  end

  describe ".publish_pre_check_submitted_event / .publish_pre_check_completed_event" do
    it "pushes in-app and emails for submitted and completed events" do
      preference =
        instance_double(
          "Preference",
          enable_in_app_pre_check_submitted_notification: true,
          enable_email_pre_check_submitted_notification: true,
          enable_in_app_pre_check_completed_notification: true,
          enable_email_pre_check_completed_notification: true
        )
      creator = instance_double("User", preference: preference)
      pre_check =
        instance_double(
          "PreCheck",
          creator: creator,
          creator_id: "u1",
          submission_event_notification_data: {
            a: 1
          },
          completed_event_notification_data: {
            b: 2
          }
        )
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(:notify_pre_check_submitted).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )
      allow(PermitHubMailer).to receive(:notify_pre_check_completed).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )

      described_class.publish_pre_check_submitted_event(pre_check)
      described_class.publish_pre_check_completed_event(pre_check)

      expect(NotificationPushJob).to have_received(:perform_async).with(
        { "u1" => { a: 1 } }
      )
      expect(NotificationPushJob).to have_received(:perform_async).with(
        { "u1" => { b: 2 } }
      )
      expect(PermitHubMailer).to have_received(
        :notify_pre_check_submitted
      ).with(pre_check)
      expect(PermitHubMailer).to have_received(
        :notify_pre_check_completed
      ).with(pre_check)
    end
  end

  describe ".publish_review_started_event" do
    it "emails and pushes based on the submitter's preference flags" do
      preference =
        instance_double(
          "Preference",
          enable_email_application_view_notification: true,
          enable_in_app_application_view_notification: true
        )
      contact = instance_double("User", id: "u1", preference: preference)
      permit_application =
        instance_double(
          "PermitApplication",
          application_message_recipients: [contact],
          review_started_event_notification_data: {
            msg: "review_started"
          }
        )
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(:notify_review_started).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )

      described_class.publish_review_started_event(permit_application)

      expect(PermitHubMailer).to have_received(:notify_review_started).with(
        permit_application,
        contact
      )
      expect(NotificationPushJob).to have_received(:perform_async).with(
        { "u1" => { msg: "review_started" } }
      )
    end

    it "sends review started to the member chosen as the submitter" do
      submitter = create(:user, :submitter)
      contact_user = create(:user, :submitter)
      project = create(:permit_project, owner: submitter)
      membership =
        create(
          :project_membership,
          permit_project: project,
          user: contact_user,
          access: :limited
        )
      permit_application =
        create(
          :permit_application,
          submitter: submitter,
          permit_project: project,
          jurisdiction: project.jurisdiction
        )
      permit_application.update!(submitter: contact_user)
      expect(permit_application.submitter_membership).to eq(membership)
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(:notify_review_started).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )

      described_class.publish_review_started_event(permit_application)

      expect(NotificationPushJob).to have_received(:perform_async).with(
        { contact_user.id => anything }
      )
      expect(PermitHubMailer).to have_received(:notify_review_started).with(
        permit_application,
        contact_user
      )
    end

    it "also notifies the user who submitted the latest version" do
      submitter = create(:user, :submitter)
      other = create(:user, :submitter)
      permit_application = create(:permit_application, submitter: submitter)
      create(
        :submission_version,
        permit_application: permit_application,
        submitted_by: other
      )
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(:notify_review_started).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )

      described_class.publish_review_started_event(permit_application)

      expect(NotificationPushJob).to have_received(:perform_async).with(
        { submitter.id => anything, other.id => anything }
      )
      expect(PermitHubMailer).to have_received(:notify_review_started).with(
        permit_application,
        submitter
      )
      expect(PermitHubMailer).to have_received(:notify_review_started).with(
        permit_application,
        other
      )
    end

    it "notifies a user once when they submitted and are the submitter" do
      submitter = create(:user, :submitter)
      permit_application = create(:permit_application, submitter: submitter)
      create(
        :submission_version,
        permit_application: permit_application,
        submitted_by: submitter
      )
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(:notify_review_started).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )

      described_class.publish_review_started_event(permit_application)

      expect(NotificationPushJob).to have_received(:perform_async).once.with(
        { submitter.id => anything }
      )
      expect(PermitHubMailer).to have_received(
        :notify_review_started
      ).once.with(permit_application, submitter)
    end
  end

  describe ".publish_resource_reminder_event" do
    it "returns when jurisdiction has no managers" do
      jurisdiction = instance_double("Jurisdiction", managers: [])
      allow(NotificationPushJob).to receive(:perform_async)
      described_class.publish_resource_reminder_event(jurisdiction, ["r1"])
      expect(NotificationPushJob).not_to have_received(:perform_async)
    end

    it "notifies managers based on preference flags" do
      pref_on =
        instance_double(
          "Preference",
          enable_in_app_resource_reminder_notification: true,
          enable_email_resource_reminder_notification: true
        )
      manager = instance_double("User", id: "u1", preference: pref_on)
      jurisdiction =
        instance_double("Jurisdiction", id: "j1", managers: [manager])
      allow(Resource).to receive(
        :resource_reminder_notification_data
      ).and_return({ msg: "remind" })
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(:remind_resource_update).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )

      described_class.publish_resource_reminder_event(jurisdiction, ["r1"])

      expect(NotificationPushJob).to have_received(:perform_async).with(
        { "u1" => { msg: "remind" } }
      )
      expect(PermitHubMailer).to have_received(:remind_resource_update).with(
        manager,
        jurisdiction,
        ["r1"]
      )
    end
  end

  describe ".publish_release_note_publish_event" do
    it "no-ops when the release note is not published" do
      release_note = instance_double("ReleaseNote", published?: false)
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_release_note_publish_event(release_note)

      expect(NotificationPushJob).not_to have_received(:perform_async)
    end

    it "pushes notifications to every kept user with the preference enabled" do
      opted_in_a = create(:user, :submitter)
      opted_in_b = create(:user, :review_manager)
      opted_out = create(:user, :submitter)
      opted_out.preference.update!(
        enable_in_app_release_note_publish_notification: false
      )
      discarded = create(:user, :submitter)
      discarded.discard

      release_note = create(:release_note, status: :published)

      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_release_note_publish_event(release_note)

      expected_payload =
        include(
          "action_type" =>
            Constants::NotificationActionTypes::RELEASE_NOTE_PUBLISH,
          "action_text" =>
            "Building Permit Hub has been updated. Read about changes and improvements in the release notes.",
          "object_data" => {
            "release_note_id" => release_note.id
          }
        )

      expect(NotificationPushJob).to have_received(:perform_async) do |hash|
        expect(hash.keys).to match_array([opted_in_a.id, opted_in_b.id])
        expect(hash.values).to all(match(expected_payload))
        # All recipients should receive the exact same payload object.
        expect(hash.values.uniq.size).to eq(1)
      end
    end

    it "does not enqueue a job when no users opted in" do
      user = create(:user, :submitter)
      user.preference.update!(
        enable_in_app_release_note_publish_notification: false
      )
      release_note = create(:release_note, status: :published)
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_release_note_publish_event(release_note)

      expect(NotificationPushJob).not_to have_received(:perform_async)
    end

    it "limits recipients to submitters when the audience is submitters" do
      submitter = create(:user, :submitter)
      create(:user, :review_manager)
      create(:user, :super_admin)
      release_note = create(:release_note, status: :published)
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_release_note_publish_event(
        release_note,
        "submitters"
      )

      expect(NotificationPushJob).to have_received(:perform_async) do |hash|
        expect(hash.keys).to eq([submitter.id])
      end
    end

    it "limits recipients to non-submitters when the audience is staff" do
      create(:user, :submitter)
      review_manager = create(:user, :review_manager)
      super_admin = create(:user, :super_admin)
      release_note = create(:release_note, status: :published)
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_release_note_publish_event(release_note, "staff")

      expect(NotificationPushJob).to have_received(:perform_async) do |hash|
        expect(hash.keys).to match_array([review_manager.id, super_admin.id])
      end
    end

    it "does not notify anyone when the audience is none" do
      create(:user, :submitter)
      create(:user, :review_manager)
      release_note = create(:release_note, status: :published)
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_release_note_publish_event(release_note, "none")

      expect(NotificationPushJob).not_to have_received(:perform_async)
    end

    it "does not notify anyone for an unknown audience" do
      create(:user, :submitter)
      create(:user, :review_manager)
      release_note = create(:release_note, status: :published)
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_release_note_publish_event(release_note, "admins")

      expect(NotificationPushJob).not_to have_received(:perform_async)
    end
  end

  describe ".publish_application_submission_event / .publish_application_revisions_request_event" do
    it "creates correct in-app and email notifications for submitters and collaborators" do
      submitter_pref =
        instance_double(
          "Preference",
          enable_in_app_application_submission_notification: true,
          enable_email_application_submission_notification: true,
          enable_in_app_application_revisions_request_notification: true,
          enable_email_application_revisions_request_notification: true
        )
      submitter =
        instance_double("User", id: "u_submit", preference: submitter_pref)

      designated_pref =
        instance_double(
          "Preference",
          enable_in_app_application_submission_notification: true,
          enable_email_application_submission_notification: false,
          enable_in_app_application_revisions_request_notification: true,
          enable_email_application_revisions_request_notification: false
        )
      designated =
        instance_double("User", id: "u_designated", preference: designated_pref)

      assignee_pref =
        instance_double(
          "Preference",
          enable_in_app_collaboration_notification: true,
          enable_email_collaboration_notification: true
        )
      assignee =
        instance_double("User", id: "u_assignee", preference: assignee_pref)

      contact = instance_double("SubmissionContact")

      permit_application =
        instance_double(
          "PermitApplication",
          permit_project: nil,
          application_message_recipients: [submitter],
          submit_event_notification_data: {
            msg: "submitted"
          },
          revisions_request_event_notification_data: {
            msg: "rev"
          },
          confirmed_submission_contacts: [contact]
        )

      allow(permit_application).to receive(
        :users_by_collaboration_options
      ) do |args|
        if args[:collaborator_type] == :delegatee
          [designated]
        else
          [assignee]
        end
      end

      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(
        :notify_submitter_application_submitted
      ).and_return(instance_double("MailerMessage", deliver_later: true))
      allow(PermitHubMailer).to receive(
        :notify_reviewer_application_received
      ).and_return(instance_double("MailerMessage", deliver_later: true))
      allow(PermitHubMailer).to receive(
        :notify_application_revisions_requested
      ).and_return(instance_double("MailerMessage", deliver_later: true))

      described_class.publish_application_submission_event(permit_application)
      described_class.publish_application_revisions_request_event(
        permit_application
      )

      expect(NotificationPushJob).to have_received(:perform_async).at_least(
        :once
      )
      expect(PermitHubMailer).to have_received(
        :notify_submitter_application_submitted
      ).at_least(:once)
      expect(PermitHubMailer).to have_received(
        :notify_reviewer_application_received
      ).at_least(:once)
      expect(PermitHubMailer).to have_received(
        :notify_application_revisions_requested
      ).with(permit_application, submitter)
    end

    it "includes a Limited submitter alongside Full members" do
      owner = create(:user, :submitter)
      contact_user = create(:user, :submitter)
      project = create(:permit_project, owner: owner)
      membership =
        create(
          :project_membership,
          permit_project: project,
          user: contact_user,
          access: :limited
        )
      permit_application =
        create(
          :permit_application,
          submitter: owner,
          permit_project: project,
          jurisdiction: project.jurisdiction
        )
      permit_application.update!(submitter: contact_user)
      expect(permit_application.submitter_membership).to eq(membership)
      allow(permit_application).to receive(
        :confirmed_submission_contacts
      ).and_return([])
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(
        :notify_submitter_application_submitted
      ).and_return(instance_double("MailerMessage", deliver_later: true))
      allow(PermitHubMailer).to receive(
        :notify_application_revisions_requested
      ).and_return(instance_double("MailerMessage", deliver_later: true))

      described_class.publish_application_submission_event(permit_application)
      described_class.publish_application_revisions_request_event(
        permit_application
      )

      expect(PermitHubMailer).to have_received(
        :notify_submitter_application_submitted
      ).with(permit_application, contact_user)
      expect(PermitHubMailer).to have_received(
        :notify_submitter_application_submitted
      ).with(permit_application, owner)
      expect(PermitHubMailer).to have_received(
        :notify_application_revisions_requested
      ).with(permit_application, contact_user)
    end
  end

  describe ".publish_applications_added_event" do
    let(:primary_preference) do
      instance_double(
        "Preference",
        enable_in_app_applications_added_notification: true,
        enable_email_applications_added_notification: true
      )
    end
    let(:alternate_preference) do
      instance_double(
        "Preference",
        enable_in_app_applications_added_notification: true,
        enable_email_applications_added_notification: true
      )
    end
    let(:primary_user) do
      instance_double("User", id: "primary-1", preference: primary_preference)
    end
    let(:alternate_user) do
      instance_double(
        "User",
        id: "alternate-1",
        preference: alternate_preference
      )
    end
    let(:permit_project) { instance_double("PermitProject", id: "project-1") }

    def added_application(id, created_by_type: "Jurisdiction")
      instance_double(
        "PermitApplication",
        id: id,
        number: "APP-#{id}",
        nickname: "Nick #{id}",
        jurisdiction_name: "North Vancouver",
        created_by_type: created_by_type
      )
    end

    before do
      contacts = [
        instance_double("ProjectMembership", user: primary_user),
        instance_double("ProjectMembership", user: alternate_user)
      ]
      memberships = double("memberships")
      filtered = double("filtered memberships")
      allow(permit_project).to receive(:project_memberships).and_return(
        memberships
      )
      allow(memberships).to receive(:where).with(
        contact_designation: %i[primary alternate]
      ).and_return(filtered)
      allow(filtered).to receive(:includes).with(:user).and_return(contacts)

      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(:notify_applications_added).and_return(
        instance_double("MailerMessage", deliver_later: true)
      )
    end

    it "notifies the primary and alternate contacts for every application in the add" do
      applications = [added_application("a1"), added_application("a2")]

      described_class.publish_applications_added_event(
        permit_project,
        applications,
        "<p>Please finish</p>"
      )

      expect(NotificationPushJob).to have_received(:perform_async).once
      expect(NotificationPushJob).to have_received(:perform_async) do |hash|
        expect(hash.keys).to contain_exactly("primary-1", "alternate-1")
        payload = hash["primary-1"]
        expect(payload["action_type"]).to eq("applications_added")
        expect(payload["action_text"]).to include(
          "North Vancouver",
          "APP-a1 (Nick a1)",
          "APP-a2 (Nick a2)",
          "Please finish"
        )
        expect(payload["object_data"]["permit_project_id"]).to eq("project-1")
        expect(payload["object_data"]["note"]).to eq("Please finish")
        expect(payload["object_data"]["applications"]).to contain_exactly(
          { "id" => "a1", "number" => "APP-a1", "nickname" => "Nick a1" },
          { "id" => "a2", "number" => "APP-a2", "nickname" => "Nick a2" }
        )
      end
      expect(PermitHubMailer).to have_received(:notify_applications_added).with(
        permit_project,
        applications,
        "<p>Please finish</p>",
        primary_user
      )
      expect(PermitHubMailer).to have_received(:notify_applications_added).with(
        permit_project,
        applications,
        "<p>Please finish</p>",
        alternate_user
      )
    end

    it "does not email when that preference is off" do
      allow(primary_preference).to receive(
        :enable_email_applications_added_notification
      ).and_return(false)
      allow(alternate_preference).to receive(
        :enable_email_applications_added_notification
      ).and_return(false)

      described_class.publish_applications_added_event(
        permit_project,
        [added_application("a1")],
        nil
      )

      expect(PermitHubMailer).not_to have_received(:notify_applications_added)
      expect(NotificationPushJob).to have_received(:perform_async).once
      expect(NotificationPushJob).to have_received(:perform_async) do |hash|
        expect(hash["primary-1"]["object_data"]).not_to have_key("note")
        expect(hash["alternate-1"]["object_data"]).not_to have_key("note")
      end
    end

    it "does not notify when the applications were added by the owner" do
      described_class.publish_applications_added_event(
        permit_project,
        [added_application("a1", created_by_type: "User")],
        "Please finish"
      )

      expect(NotificationPushJob).not_to have_received(:perform_async)
      expect(PermitHubMailer).not_to have_received(:notify_applications_added)
    end
  end

  describe "private email notifications for external api keys" do
    it "sends template update emails to active external api keys for eligible jurisdictions" do
      template_version = instance_double("TemplateVersion")

      api_key = instance_double("ExternalApiKey")
      mail = instance_double("MailerMessage", deliver_later: true)
      allow(PermitHubMailer).to receive(
        :notify_external_api_key_template_update
      ).and_return(mail)

      keys_relation = double("ExternalApiKeysRelation")
      keys_where_chain = double("KeysWhereChain")
      allow(keys_relation).to receive(:where).and_return(keys_relation)
      allow(keys_relation).to receive(:where).with(no_args).and_return(
        keys_where_chain
      )
      allow(keys_where_chain).to receive(:not).and_return(keys_relation)
      allow(keys_relation).to receive(:each).and_yield(api_key)

      jurisdiction =
        instance_double("Jurisdiction", external_api_keys: keys_relation)

      api_jurisdictions = double("ApiJurisdictionsRelation")
      api_where_chain = double("ApiWhereChain")
      allow(api_jurisdictions).to receive(:where).and_return(api_jurisdictions)
      allow(api_jurisdictions).to receive(:where).with(id: ["j1"]).and_return(
        api_jurisdictions
      )
      allow(api_jurisdictions).to receive(:where).with(no_args).and_return(
        api_where_chain
      )
      allow(api_where_chain).to receive(:not).and_return(api_jurisdictions)
      allow(api_jurisdictions).to receive(:find_each).and_yield(jurisdiction)

      allow(Jurisdiction).to receive(:where).with(
        external_api_state: "j_on"
      ).and_return(api_jurisdictions)

      described_class.send(
        :send_external_api_key_notifications,
        template_version,
        ["j1"],
        ["j2"],
        change_type: "minor",
        diff_summary: "diff"
      )

      expect(PermitHubMailer).to have_received(
        :notify_external_api_key_template_update
      ).with(
        template_version,
        api_key,
        change_type: "minor",
        diff_summary: "diff"
      )
    end
  end

  describe "private helpers" do
    it "activity_metadata handles scalar and hash metadata shapes" do
      activity = double("Activity", total_count: 5)
      expect(
        described_class.send(:activity_metadata, "u1", activity, :total_count)
      ).to eq(5)

      activity2 = double("Activity", total_count: { "u1" => 7 })
      expect(
        described_class.send(:activity_metadata, "u1", activity2, :total_count)
      ).to eq(7)
    end
  end

  describe "private helpers" do
    it "determine_file_owner returns the submitter for a permit application attachment" do
      submitter = instance_double("User")
      # case/when uses is_a?, which an instance double does not pass.
      pa = PermitApplication.new
      allow(pa).to receive(:permit_project).and_return(nil)
      allow(pa).to receive(:application_message_recipients).and_return(
        [submitter]
      )
      file_attachment = instance_double("FileAttachment", attached_to: pa)

      owners = described_class.send(:determine_file_owner, file_attachment)

      expect(owners).to eq([submitter])
    end

    it "determine_file_owner returns super admins for requirement block attachment" do
      rb = RequirementBlock.new
      file_attachment = instance_double("FileAttachment", attached_to: rb)
      admins = [instance_double("User")]
      allow(User).to receive(:where).with(role: :super_admin).and_return(admins)

      owners = described_class.send(:determine_file_owner, file_attachment)

      expect(owners).to eq(admins)
    end

    it "determine_file_owner returns jurisdiction managers for resource attachments" do
      manager = instance_double("User")
      jurisdiction = instance_double("Jurisdiction", managers: [manager])
      resource = Resource.new
      allow(resource).to receive(:jurisdiction).and_return(jurisdiction)
      file_attachment = instance_double("FileAttachment", attached_to: resource)

      owners = described_class.send(:determine_file_owner, file_attachment)

      expect(owners).to eq([manager])
    end

    it "determine_file_owner falls back to common user accessors" do
      owner = instance_double("User")
      attached_to = OpenStruct.new(creator: owner)
      file_attachment =
        instance_double("FileAttachment", attached_to: attached_to)

      owners = described_class.send(:determine_file_owner, file_attachment)
      expect(owners).to eq([owner])
    end

    it "determine_file_owner returns nil when attached_to is blank" do
      file_attachment = instance_double("FileAttachment", attached_to: nil)
      expect(
        described_class.send(:determine_file_owner, file_attachment)
      ).to be_nil
    end
  end

  describe ".publish_permit_collaboration_assignment_event / .publish_permit_collaboration_unassignment_event" do
    it "pushes assignment/unassignment notification payloads" do
      preference =
        instance_double(
          "Preference",
          enable_in_app_collaboration_notification: true
        )
      user = instance_double("User", id: "u1", preference: preference)
      collaborator = instance_double("Collaborator", user_id: "u1", user: user)
      permit_collaboration =
        instance_double(
          "PermitCollaboration",
          collaborator: collaborator,
          collaboration_assignment_notification_data: {
            a: 1
          },
          collaboration_unassignment_notification_data: {
            b: 2
          }
        )
      allow(NotificationPushJob).to receive(:perform_async)

      described_class.publish_permit_collaboration_assignment_event(
        permit_collaboration
      )
      described_class.publish_permit_collaboration_unassignment_event(
        permit_collaboration
      )

      expect(NotificationPushJob).to have_received(:perform_async).with(
        { "u1" => { a: 1 } }
      )
      expect(NotificationPushJob).to have_received(:perform_async).with(
        { "u1" => { b: 2 } }
      )
    end
  end

  describe ".publish_new_template_version_publish_event" do
    it "emails managers but not submitters with outdated drafts" do
      allow(NotificationPushJob).to receive(:perform_async)
      mail = instance_double("MailerMessage", deliver_later: true)
      allow(PermitHubMailer).to receive(
        :notify_new_template_version_published
      ).and_return(mail)

      jurisdiction = create(:sub_district)
      manager = create(:user, :review_manager, jurisdiction: jurisdiction)
      submitter = create(:user, :submitter)
      requirement_template = create(:requirement_template)
      old_template_version =
        create(
          :template_version,
          requirement_template: requirement_template,
          status: :deprecated,
          deprecation_reason: :new_publish,
          version_date: Date.new(2026, 1, 1)
        )
      new_template_version =
        create(
          :template_version,
          requirement_template: requirement_template,
          status: :published,
          version_date: Date.new(2026, 2, 1)
        )

      create(
        :permit_application,
        submitter: submitter,
        template_version: old_template_version
      )

      described_class.publish_new_template_version_publish_event(
        new_template_version
      )

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(manager.id, submitter.id)
      end
      expect(PermitHubMailer).to have_received(
        :notify_new_template_version_published
      ).with(
        new_template_version,
        manager,
        jurisdiction: jurisdiction,
        change_type: :no_action,
        diff_summary: anything
      )
      expect(PermitHubMailer).not_to have_received(
        :notify_new_template_version_published
      ).with(new_template_version, submitter, any_args)
    end

    it "warns the member chosen as the submitter" do
      allow(NotificationPushJob).to receive(:perform_async)
      allow(PermitHubMailer).to receive(
        :notify_new_template_version_published
      ).and_return(instance_double("MailerMessage", deliver_later: true))
      jurisdiction = create(:sub_district)
      manager = create(:user, :review_manager, jurisdiction: jurisdiction)
      submitter = create(:user, :submitter)
      contact_user = create(:user, :submitter)
      project =
        create(:permit_project, owner: submitter, jurisdiction: jurisdiction)
      membership =
        create(
          :project_membership,
          permit_project: project,
          user: contact_user,
          access: :limited
        )
      requirement_template = create(:requirement_template)
      old_template_version =
        create(
          :template_version,
          requirement_template: requirement_template,
          status: :deprecated,
          deprecation_reason: :new_publish,
          version_date: Date.new(2026, 1, 1)
        )
      new_template_version =
        create(
          :template_version,
          requirement_template: requirement_template,
          status: :published,
          version_date: Date.new(2026, 2, 1)
        )
      permit_application =
        create(
          :permit_application,
          submitter: submitter,
          permit_project: project,
          template_version: old_template_version
        )
      permit_application.update!(submitter: contact_user)
      expect(permit_application.submitter_membership).to eq(membership)

      described_class.publish_new_template_version_publish_event(
        new_template_version
      )

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to include(contact_user.id, manager.id)
        expect(payload.keys).not_to include(submitter.id)
      end
    end
  end

  describe ".publish_customization_update_event" do
    it "notifies only submitters with drafts in the customizing jurisdiction" do
      allow(NotificationPushJob).to receive(:perform_async)

      requirement_template = create(:requirement_template)
      template_version =
        create(:template_version, requirement_template: requirement_template)

      jurisdiction_customized = create(:sub_district)
      jurisdiction_other = create(:sub_district)

      customization =
        create(
          :jurisdiction_template_version_customization,
          jurisdiction: jurisdiction_customized,
          template_version: template_version
        )

      matching_submitter = create(:user, :submitter)
      other_submitter = create(:user, :submitter)

      create(
        :permit_application,
        submitter: matching_submitter,
        template_version: template_version,
        jurisdiction: jurisdiction_customized
      )

      create(
        :permit_application,
        submitter: other_submitter,
        template_version: template_version,
        jurisdiction: jurisdiction_other
      )

      described_class.publish_customization_update_event(customization)

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(matching_submitter.id)
      end
    end

    it "notifies the member chosen as the submitter" do
      allow(NotificationPushJob).to receive(:perform_async)
      requirement_template = create(:requirement_template)
      template_version =
        create(:template_version, requirement_template: requirement_template)
      jurisdiction = create(:sub_district)
      customization =
        create(
          :jurisdiction_template_version_customization,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      submitter = create(:user, :submitter)
      contact_user = create(:user, :submitter)
      project =
        create(:permit_project, owner: submitter, jurisdiction: jurisdiction)
      membership =
        create(
          :project_membership,
          permit_project: project,
          user: contact_user,
          access: :limited
        )
      permit_application =
        create(
          :permit_application,
          submitter: submitter,
          permit_project: project,
          template_version: template_version
        )
      permit_application.update!(submitter: contact_user)
      expect(permit_application.submitter_membership).to eq(membership)

      described_class.publish_customization_update_event(customization)

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(contact_user.id)
      end
    end

    it "throttles repeated notifications for the same jurisdiction and template version" do
      allow(NotificationPushJob).to receive(:perform_async)
      allow(Rails.cache).to receive(:write).and_return(true, false)

      requirement_template = create(:requirement_template)
      template_version =
        create(:template_version, requirement_template: requirement_template)
      jurisdiction = create(:sub_district)
      customization =
        create(
          :jurisdiction_template_version_customization,
          jurisdiction: jurisdiction,
          template_version: template_version
        )
      submitter = create(:user, :submitter)

      create(
        :permit_application,
        submitter: submitter,
        template_version: template_version,
        jurisdiction: jurisdiction
      )

      2.times do
        described_class.publish_customization_update_event(customization)
      end

      expect(Rails.cache).to have_received(:write).with(
        "customization_update_notification:" \
          "#{jurisdiction.id}:#{template_version.id}",
        true,
        expires_in: 2.hours,
        unless_exist: true
      ).twice
      expect(NotificationPushJob).to have_received(:perform_async).once
    end
  end

  describe ".publish_project_meeting_submitted_event" do
    it "respects submitter email and in-app preferences" do
      meeting = create(:project_meeting)
      meeting.requested_by.preference.update!(
        enable_email_project_meeting_submitted_notification: false,
        enable_in_app_project_meeting_submitted_notification: true
      )
      allow(NotificationPushJob).to receive(:perform_async)

      expect {
        described_class.publish_project_meeting_submitted_event(meeting)
      }.not_to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_submitted
      )

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(meeting.requested_by.id)
      end
    end
  end

  describe ".publish_project_meeting_request_received_event" do
    it "sends only to jurisdiction project meeting notification recipient emails" do
      meeting = create(:project_meeting)
      create(
        :meeting_submission_contact,
        jurisdiction: meeting.permit_project.jurisdiction,
        email: "meetings@example.com"
      )

      expect {
        described_class.publish_project_meeting_request_received_event(meeting)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_submitted_to_jurisdiction
      ).with(meeting, "meetings@example.com")
    end

    it "does not send jurisdiction email when no recipients are configured" do
      meeting = create(:project_meeting)

      expect {
        described_class.publish_project_meeting_request_received_event(meeting)
      }.not_to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_submitted_to_jurisdiction
      )
    end
  end

  describe ".publish_property_information_request_received_event" do
    it "sends only to confirmed property information recipient emails when enabled and requested" do
      meeting = create(:project_meeting, request_property_information: true)
      jurisdiction = meeting.permit_project.jurisdiction
      create(
        :property_information_submission_contact,
        jurisdiction: jurisdiction,
        email: "property-info@example.com"
      )
      jurisdiction.update!(property_information_requests_enabled: true)

      expect {
        described_class.publish_property_information_request_received_event(
          meeting
        )
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_property_information_requested
      ).with(meeting, "property-info@example.com")
    end

    it "does not send when property information requests are disabled" do
      meeting = create(:project_meeting, request_property_information: true)
      create(
        :property_information_submission_contact,
        jurisdiction: meeting.permit_project.jurisdiction,
        email: "property-info@example.com"
      )

      expect {
        described_class.publish_property_information_request_received_event(
          meeting
        )
      }.not_to have_enqueued_mail(
        PermitHubMailer,
        :notify_property_information_requested
      )
    end

    it "does not send when the submitter did not request property information" do
      meeting = create(:project_meeting, request_property_information: false)
      jurisdiction = meeting.permit_project.jurisdiction
      create(
        :property_information_submission_contact,
        jurisdiction: jurisdiction,
        email: "property-info@example.com"
      )
      jurisdiction.update!(property_information_requests_enabled: true)

      expect {
        described_class.publish_property_information_request_received_event(
          meeting
        )
      }.not_to have_enqueued_mail(
        PermitHubMailer,
        :notify_property_information_requested
      )
    end

    it "does not send when no recipients are configured" do
      meeting = create(:project_meeting, request_property_information: true)
      meeting.permit_project.jurisdiction.update_column(
        :property_information_requests_enabled,
        true
      )

      expect {
        described_class.publish_property_information_request_received_event(
          meeting
        )
      }.not_to have_enqueued_mail(
        PermitHubMailer,
        :notify_property_information_requested
      )
    end
  end

  describe ".publish_project_meeting_scheduled_event" do
    it "sends the scheduled meeting email to the requester and an in-app notification" do
      meeting =
        create(
          :project_meeting,
          :scheduled,
          contact_method: :phone,
          meeting_url: nil
        )
      allow(NotificationPushJob).to receive(:perform_async)

      expect {
        described_class.publish_project_meeting_scheduled_event(meeting)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_scheduled
      ).with(meeting, meeting.requested_by)

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(meeting.requested_by.id)
        expect(payload[meeting.requested_by.id]["action_type"]).to eq(
          Constants::NotificationActionTypes::PROJECT_MEETING_SCHEDULED
        )
        expect(payload[meeting.requested_by.id]["action_text"]).to include(
          "has been accepted and a meeting time has been scheduled"
        )
      end
    end

    it "sends scheduled meeting emails to jurisdiction project meeting contacts" do
      meeting =
        create(
          :project_meeting,
          :scheduled,
          contact_method: :phone,
          meeting_url: nil
        )
      create(
        :meeting_submission_contact,
        jurisdiction: meeting.permit_project.jurisdiction,
        email: "meetings@example.com"
      )

      expect {
        described_class.publish_project_meeting_scheduled_event(meeting)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_scheduled_to_jurisdiction
      ).with(meeting, "meetings@example.com")
    end
  end

  describe ".publish_project_meeting_rescheduled_event" do
    it "sends the rescheduled meeting email to the requester and an in-app notification" do
      meeting =
        create(
          :project_meeting,
          :scheduled,
          contact_method: :phone,
          meeting_url: nil
        )
      allow(NotificationPushJob).to receive(:perform_async)

      expect {
        described_class.publish_project_meeting_rescheduled_event(meeting)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_rescheduled
      ).with(meeting, meeting.requested_by)

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(meeting.requested_by.id)
        expect(payload[meeting.requested_by.id]["action_type"]).to eq(
          Constants::NotificationActionTypes::PROJECT_MEETING_RESCHEDULED
        )
      end
    end

    it "sends rescheduled meeting emails to jurisdiction project meeting contacts" do
      meeting =
        create(
          :project_meeting,
          :scheduled,
          contact_method: :phone,
          meeting_url: nil
        )
      create(
        :meeting_submission_contact,
        jurisdiction: meeting.permit_project.jurisdiction,
        email: "meetings@example.com"
      )

      expect {
        described_class.publish_project_meeting_rescheduled_event(meeting)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_rescheduled_to_jurisdiction
      ).with(meeting, "meetings@example.com")
    end
  end

  describe ".publish_project_meeting_note_added_event" do
    let(:project) { create(:permit_project) }
    let(:creator) { create(:user, :submitter) }
    let(:alternate) { create(:user, :submitter) }
    let(:author) { create(:user, :reviewer) }
    let(:meeting) do
      create(
        :project_meeting,
        :open,
        permit_project: project,
        requested_by: creator
      )
    end
    let(:note) do
      create(
        :note,
        noteable: meeting,
        user: author,
        body: "<p>Please review the setback.</p>"
      )
    end

    before do
      create(
        :project_membership,
        permit_project: project,
        user: alternate,
        contact_designation: :alternate
      )
      create(
        :project_membership,
        :pending_invitation,
        permit_project: project,
        contact_designation: :alternate
      )
      allow(NotificationPushJob).to receive(:perform_async)
    end

    it "notifies primary and alternate contacts and the meeting creator once each" do
      expect {
        described_class.publish_project_meeting_note_added_event(meeting, note)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_note_added
      ).with(meeting, note, project.owner).and have_enqueued_mail(
              PermitHubMailer,
              :notify_project_meeting_note_added
            ).with(meeting, note, alternate).and have_enqueued_mail(
                    PermitHubMailer,
                    :notify_project_meeting_note_added
                  ).with(meeting, note, creator)

      expect(NotificationPushJob).to have_received(:perform_async).once
      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(
          project.owner.id,
          alternate.id,
          creator.id
        )
        data = payload[creator.id]
        expect(data["action_type"]).to eq(
          Constants::NotificationActionTypes::PROJECT_MEETING_NOTE_ADDED
        )
        expect(data["action_text"]).to include(
          project.jurisdiction.qualified_name,
          project.number
        )
        expect(data["object_data"]).to eq(
          "permit_project_id" => project.id,
          "project_meeting_id" => meeting.id,
          "note_id" => note.id
        )
      end
    end

    it "notifies a creator who is already the primary contact only once" do
      meeting.update!(requested_by: project.owner)

      expect {
        described_class.publish_project_meeting_note_added_event(meeting, note)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_note_added
      ).exactly(2).times

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(project.owner.id, alternate.id)
      end
    end

    it "skips the note author" do
      note.update!(user: alternate)

      expect {
        described_class.publish_project_meeting_note_added_event(meeting, note)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_note_added
      ).exactly(2).times

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(project.owner.id, creator.id)
      end
    end

    it "drops a channel when that preference is off and skips a user with no preference" do
      project.owner.preference.update!(
        enable_email_project_meeting_note_added_notification: false
      )
      alternate.preference.update!(
        enable_in_app_project_meeting_note_added_notification: false
      )
      creator.preference.destroy!
      creator.reload

      expect {
        described_class.publish_project_meeting_note_added_event(meeting, note)
      }.to have_enqueued_mail(
        PermitHubMailer,
        :notify_project_meeting_note_added
      ).with(meeting, note, alternate).and have_enqueued_mail(
              PermitHubMailer,
              :notify_project_meeting_note_added
            ).exactly(1).times

      expect(NotificationPushJob).to have_received(:perform_async) do |payload|
        expect(payload.keys).to contain_exactly(project.owner.id)
      end
    end
  end
end
