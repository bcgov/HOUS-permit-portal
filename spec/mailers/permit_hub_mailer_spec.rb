require "rails_helper"

RSpec.describe PermitHubMailer, type: :mailer do
  include ActiveSupport::Testing::TimeHelpers
  let(:mailer) { described_class.new }

  let(:confirmed_user) do
    instance_double(
      "User",
      email: "user@example.com",
      first_name: "Jane",
      name: "Jane Smith",
      discarded?: false,
      confirmed?: true,
      submitter?: true,
      preference:
        instance_double(
          "Preference",
          enable_email_collaboration_notification: true
        ),
      omniauth_provider_label: nil,
      omniauth_provider: "idir",
      omniauth_username: nil
    )
  end

  let(:unconfirmed_user) do
    instance_double(
      "User",
      email: "u@example.com",
      discarded?: false,
      confirmed?: false
    )
  end

  before do
    allow(mailer).to receive(:send_mail).and_return(:ok)
    allow(FrontendUrlHelper).to receive(:frontend_url).and_return(
      "http://example.test/x"
    )
    allow(FrontendUrlHelper).to receive(:root_url).and_return(
      "http://example.test/"
    )
    allow(Rails.logger).to receive(:info)
    allow(Rails.logger).to receive(:error)
  end

  describe "#send_user_mail" do
    it "does not send when user is unconfirmed" do
      mailer.instance_variable_set(:@user, unconfirmed_user)
      mailer.send_user_mail(
        email: unconfirmed_user.email,
        template_key: "welcome"
      )
      expect(mailer).not_to have_received(:send_mail)
    end

    it "does not send when user is discarded" do
      user =
        instance_double(
          "User",
          email: "d@example.com",
          discarded?: true,
          confirmed?: true
        )
      mailer.instance_variable_set(:@user, user)
      mailer.send_user_mail(email: user.email, template_key: "welcome")
      expect(mailer).not_to have_received(:send_mail)
    end

    it "sends when user is confirmed and not discarded" do
      mailer.instance_variable_set(:@user, confirmed_user)
      mailer.send_user_mail(
        email: confirmed_user.email,
        template_key: "welcome"
      )
      expect(mailer).to have_received(:send_mail).with(
        email: confirmed_user.email,
        template_key: "welcome"
      )
    end
  end

  it "welcome sends user mail" do
    mailer.welcome(confirmed_user)
    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "welcome"
    )
  end

  it "account_closed bypasses send_user_mail checks" do
    discarded =
      instance_double(
        "User",
        email: "x@example.com",
        discarded?: true,
        confirmed?: false
      )
    mailer.account_closed(discarded)
    expect(mailer).to have_received(:send_mail).with(
      email: discarded.email,
      template_key: "account_closed"
    )
  end

  it "notify_permit_collaboration returns when no permit_application" do
    permit_collaboration =
      instance_double(
        "PermitCollaboration",
        collaborator: instance_double("Collaborator", user: confirmed_user),
        permit_application: nil
      )

    mailer.notify_permit_collaboration(
      permit_collaboration: permit_collaboration
    )
    expect(mailer).not_to have_received(:send_mail)
  end

  it "notify_project_grant sends an application grant email" do
    grant =
      instance_double(
        "ProjectGrant",
        block?: false,
        application?: true,
        permit_application:
          instance_double("PermitApplication", permit_project: nil),
        project_membership:
          instance_double("ProjectMembership", user: confirmed_user)
      )

    mailer.notify_project_grant(grant)

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: :notify_project_grant,
      subject_key: :notify_project_application_grant
    )
  end

  it "notify_project_grant sends a block grant email" do
    grant =
      instance_double(
        "ProjectGrant",
        block?: true,
        application?: false,
        requirement_block_id: "block-1",
        permit_application:
          instance_double(
            "PermitApplication",
            permit_project: nil,
            template_version:
              instance_double(
                "TemplateVersion",
                requirement_blocks_json: {
                  "block-1" => {
                    "name" => "Energy"
                  }
                }
              )
          ),
        project_membership:
          instance_double("ProjectMembership", user: confirmed_user)
      )

    mailer.notify_project_grant(grant)

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: :notify_project_grant,
      subject_key: :notify_project_block_grant
    )
    expect(mailer.instance_variable_get(:@requirement_block_name)).to eq(
      "Energy"
    )
  end

  it "notify_block_status_ready returns when user preference disabled" do
    permit_block_status =
      instance_double("PermitBlockStatus", block_exists?: true)
    user =
      instance_double(
        "User",
        email: "x@example.com",
        discarded?: false,
        confirmed?: true,
        preference:
          instance_double(
            "Preference",
            enable_email_collaboration_notification: false
          )
      )

    mailer.notify_block_status_ready(
      permit_block_status: permit_block_status,
      user: user
    )
    expect(mailer).not_to have_received(:send_mail)
  end

  it "notifies user archive warning and handles invalid retention days env" do
    allow(ENV).to receive(:fetch).and_call_original
    allow(ENV).to receive(:fetch).with(
      "USER_DELETE_AFTER_DAYS",
      anything
    ).and_return("not-a-number")

    mailer.notify_user_archive_warning(confirmed_user, 5)

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "user_archive_warning",
      subject_i18n_params: {
        days: 5
      }
    )
  end

  it "notifies user delete warning via send_mail" do
    mailer.notify_user_delete_warning(confirmed_user, 2)
    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "user_delete_warning",
      subject_i18n_params: {
        days: 2
      }
    )
  end

  %w[user_archive_warning user_delete_warning].each do |template|
    it "renders #{template} on the Vancouver day after the last clock change" do
      mailer.instance_variable_set(:@user, User.new(first_name: "Example"))
      mailer.instance_variable_set(
        :@scheduled_date,
        Time.iso8601("2027-02-01T07:30:00Z")
      )
      html =
        mailer.render_to_string(
          template: "permit_hub_mailer/#{template}",
          layout: false
        )
      expect(html).to include("February 1, 2027 at 12:30 AM Pacific Time")
      expect(html).not_to include("January 31")
    end
  end

  it "sends onboarding and new jurisdiction membership emails" do
    jurisdiction = instance_double("Jurisdiction")
    allow(Jurisdiction).to receive(:find).with("j-1").and_return(jurisdiction)

    mailer.onboarding(confirmed_user)
    mailer.new_jurisdiction_membership(confirmed_user, "j-1")

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "onboarding"
    )
    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "new_jurisdiction_membership"
    )
  end

  it "sends submitter and reviewer permit application notifications" do
    permit_application =
      instance_double(
        "PermitApplication",
        number: "PA-1",
        submitter: confirmed_user,
        application_message_recipient: confirmed_user
      )
    contact =
      instance_double("SubmissionContact", email: "reviewer@example.com")

    mailer.notify_submitter_application_submitted(
      permit_application,
      confirmed_user
    )
    mailer.notify_reviewer_application_received(contact, permit_application)
    mailer.notify_review_started(permit_application)
    mailer.notify_application_revisions_requested(
      permit_application,
      confirmed_user
    )

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_submitter_application_submitted"
    )
    expect(mailer).to have_received(:send_mail).with(
      email: "reviewer@example.com",
      template_key: "notify_reviewer_application_received",
      subject_i18n_params: {
        permit_application_number: "PA-1"
      }
    )
    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_review_started",
      subject_i18n_params: {
        permit_application_number: "PA-1"
      }
    )
    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_application_revisions_requested",
      subject_i18n_params: {
        permit_application_number: "PA-1"
      }
    )
  end

  it "sends pre-check notifications" do
    pre_check = instance_double("PreCheck", creator: confirmed_user)
    mailer.notify_pre_check_submitted(pre_check)
    mailer.notify_pre_check_completed(pre_check)

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_pre_check_submitted"
    )
    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_pre_check_completed"
    )
  end

  it "sends project meeting submitted notification" do
    jurisdiction =
      instance_double(
        "Jurisdiction",
        disambiguated_name: "Capital Regional District"
      )
    permit_project =
      instance_double(
        "PermitProject",
        id: "project-id",
        number: "P-123",
        full_address: "1208 North Rd, Gabriola Island, BC",
        jurisdiction: jurisdiction
      )
    project_meeting =
      instance_double(
        "ProjectMeeting",
        requested_by: confirmed_user,
        contact_email: "jane@example.com",
        contact_name: "Jane Smith",
        permit_project: permit_project
      )

    mailer.notify_project_meeting_submitted(project_meeting, confirmed_user)

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_project_meeting_submitted"
    )
  end

  it "sends project meeting submitted jurisdiction notification" do
    jurisdiction =
      instance_double(
        "Jurisdiction",
        id: "jurisdiction-id",
        disambiguated_name: "Capital Regional District"
      )
    permit_project =
      instance_double(
        "PermitProject",
        id: "project-id",
        number: "P-123",
        full_address: "1208 North Rd, Gabriola Island, BC",
        jurisdiction: jurisdiction
      )
    project_meeting =
      instance_double(
        "ProjectMeeting",
        requested_by: confirmed_user,
        contact_email: "jane@example.com",
        contact_name: "Jane Smith",
        requester_relationship: "owners_representative",
        permit_project: permit_project
      )

    mailer.notify_project_meeting_submitted_to_jurisdiction(
      project_meeting,
      "meetings@example.com"
    )

    expect(mailer).to have_received(:send_mail).with(
      email: "meetings@example.com",
      template_key: "notify_project_meeting_submitted_to_jurisdiction",
      subject_i18n_params: {
        project_number: "P-123"
      }
    )
  end

  it "sends property information request notification" do
    jurisdiction =
      instance_double(
        "Jurisdiction",
        id: "jurisdiction-id",
        disambiguated_name: "Capital Regional District"
      )
    permit_project =
      instance_double(
        "PermitProject",
        id: "project-id",
        number: "P-123",
        full_address: "1208 North Rd, Gabriola Island, BC",
        jurisdiction: jurisdiction
      )
    project_meeting =
      instance_double(
        "ProjectMeeting",
        requested_by: confirmed_user,
        contact_email: "jane@example.com",
        contact_name: "Jane Smith",
        requester_relationship: "owners_representative",
        permit_project: permit_project
      )

    mailer.notify_property_information_requested(
      project_meeting,
      "property-info@example.com"
    )

    expect(mailer).to have_received(:send_mail).with(
      email: "property-info@example.com",
      template_key: "notify_property_information_requested",
      subject_i18n_params: {
        project_number: "P-123"
      }
    )
  end

  it "sends project meeting scheduled notification" do
    jurisdiction =
      instance_double(
        "Jurisdiction",
        slug: "capital-regional-district",
        office_email: "planning@example.com",
        office_telephone: "2505551212"
      )
    permit_project =
      instance_double(
        "PermitProject",
        id: "project-id",
        title: "Winnipeg St Landscaping Project",
        number: "P-123",
        jurisdiction: jurisdiction
      )
    project_meeting =
      instance_double(
        "ProjectMeeting",
        id: "meeting-id",
        requested_by: confirmed_user,
        contact_email: "jane@example.com",
        contact_name: "Jane Smith",
        contact_method: "videoconference",
        confirmed_date: Time.iso8601("2027-01-15T20:00:00Z"),
        meeting_url: "https://example.com/meeting",
        permit_project: permit_project,
        updated_at: Time.zone.parse("2026-01-20 08:00")
      )
    attachments_hash = {}
    allow(mailer).to receive(:attachments).and_return(attachments_hash)

    mailer.notify_project_meeting_scheduled(project_meeting, confirmed_user)

    expect(mailer.instance_variable_get(:@meeting_datetime)).to eq(
      "Jan 15, 2027 at 1:00 pm PT"
    )

    expect(attachments_hash.keys.first).to end_with(".ics")
    expect(attachments_hash.values.first[:mime_type]).to include(
      "text/calendar"
    ).and include("method=REQUEST")
    expect(attachments_hash.values.first[:content]).to include(
      "BEGIN:VCALENDAR"
    ).and include("METHOD:REQUEST", "DTSTART:20270115T200000Z")
    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_project_meeting_scheduled"
    )
  end

  it "includes the meeting note and a link to the meeting" do
    user =
      instance_double(
        "User",
        email: "jane@example.com",
        first_name: "Jane",
        name: "Jane Smith",
        discarded?: false,
        confirmed?: true
      )
    permit_project =
      instance_double("PermitProject", id: "project-id", number: "P-123")
    project_meeting =
      instance_double(
        "ProjectMeeting",
        id: "meeting-id",
        permit_project: permit_project
      )
    note =
      instance_double(
        "Note",
        id: "note-id",
        body: "<p>Please review the setback.</p>"
      )
    allow(note).to receive(:author_name_for).with(user).and_return(
      "Capital Regional District"
    )
    allow(FrontendUrlHelper).to receive(:frontend_url).and_return(
      "http://example.test/projects/project-id/meetings/meeting-id#note-note-id"
    )

    mail =
      described_class.notify_project_meeting_note_added(
        project_meeting,
        note,
        user
      )

    expect(mail.subject).to include("Meeting notes added for project P-123")
    expect(mail.body.encoded).to include(
      "Please review the setback.",
      "Capital Regional District",
      "http://example.test/projects/project-id/meetings/meeting-id#note-note-id"
    )
  end

  it "sends project meeting scheduled jurisdiction notification" do
    jurisdiction =
      instance_double("Jurisdiction", slug: "capital-regional-district")
    permit_project =
      instance_double(
        "PermitProject",
        id: "project-id",
        title: nil,
        number: "P-123",
        full_address: "1127 Winnipeg St",
        jurisdiction: jurisdiction
      )
    project_meeting =
      instance_double(
        "ProjectMeeting",
        id: "meeting-id",
        requested_by: confirmed_user,
        contact_name: "Jane Smith",
        contact_email: "jane@example.com",
        contact_phone_number: nil,
        contact_method: "phone",
        confirmed_date: Time.zone.parse("2026-01-20 09:30"),
        meeting_url: nil,
        permit_project: permit_project,
        updated_at: Time.zone.parse("2026-01-20 08:00")
      )

    mailer.notify_project_meeting_scheduled_to_jurisdiction(
      project_meeting,
      "meetings@example.com"
    )

    expect(mailer).to have_received(:send_mail).with(
      email: "meetings@example.com",
      template_key: "notify_project_meeting_scheduled_to_jurisdiction",
      subject_i18n_params: {
        project_number: "P-123"
      }
    )
  end

  it "sends project meeting rescheduled submitter notification" do
    jurisdiction =
      instance_double(
        "Jurisdiction",
        slug: "capital-regional-district",
        office_email: "planning@example.com",
        office_telephone: "2505551212"
      )
    permit_project =
      instance_double(
        "PermitProject",
        id: "project-id",
        title: "Winnipeg St Landscaping Project",
        number: "P-123",
        jurisdiction: jurisdiction
      )
    project_meeting =
      instance_double(
        "ProjectMeeting",
        id: "meeting-id",
        requested_by: confirmed_user,
        contact_email: "jane@example.com",
        contact_name: "Jane Smith",
        contact_method: "videoconference",
        confirmed_date: Time.zone.parse("2026-01-20 09:30"),
        meeting_url: "https://example.com/meeting",
        permit_project: permit_project,
        updated_at: Time.zone.parse("2026-01-20 08:00")
      )

    mailer.notify_project_meeting_rescheduled(project_meeting, confirmed_user)

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_project_meeting_rescheduled"
    )
  end

  it "sends project meeting rescheduled jurisdiction notification" do
    jurisdiction =
      instance_double("Jurisdiction", slug: "capital-regional-district")
    permit_project =
      instance_double(
        "PermitProject",
        id: "project-id",
        title: nil,
        number: "P-123",
        full_address: "1127 Winnipeg St",
        jurisdiction: jurisdiction
      )
    project_meeting =
      instance_double(
        "ProjectMeeting",
        id: "meeting-id",
        requested_by: confirmed_user,
        contact_name: "Jane Smith",
        contact_email: "jane@example.com",
        contact_phone_number: nil,
        contact_method: "phone",
        confirmed_date: Time.zone.parse("2026-01-20 09:30"),
        meeting_url: nil,
        permit_project: permit_project,
        updated_at: Time.zone.parse("2026-01-20 08:00")
      )

    mailer.notify_project_meeting_rescheduled_to_jurisdiction(
      project_meeting,
      "meetings@example.com"
    )

    expect(mailer).to have_received(:send_mail).with(
      email: "meetings@example.com",
      template_key: "notify_project_meeting_rescheduled_to_jurisdiction",
      subject_i18n_params: {
        project_number: "P-123"
      }
    )
  end

  it "sends template version published notification and sets inbox setup urls when contact missing" do
    template_version =
      instance_double(
        "TemplateVersion",
        label: "Label",
        version_date: Date.new(2026, 1, 1)
      )
    jurisdiction =
      instance_double("Jurisdiction", slug: "jur", external_api_enabled?: true)
    confirmed_contacts = double("ConfirmedContacts", exists?: false)
    allow(jurisdiction).to receive(:confirmed_submission_contacts).and_return(
      confirmed_contacts
    )

    mailer.notify_new_template_version_published(
      template_version,
      confirmed_user,
      jurisdiction: jurisdiction,
      change_type: :new_template,
      diff_summary: "diff"
    )

    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "notify_new_template_version_published",
      subject_i18n_params: hash_including(:template_label, :version_date),
      subject_key: "notify_template_version_new_template"
    )
  end

  it "sends external api key template update when notification email present" do
    jurisdiction =
      instance_double(
        "Jurisdiction",
        slug: "jur",
        qualified_name: "Jur",
        external_api_enabled?: true
      )
    external_api_key =
      instance_double(
        "ExternalApiKey",
        jurisdiction: jurisdiction,
        notification_email: "api@example.com"
      )
    template_version =
      instance_double(
        "TemplateVersion",
        label: "Label",
        version_date: Date.new(2026, 1, 1)
      )

    mailer.notify_external_api_key_template_update(
      template_version,
      external_api_key,
      change_type: :action_required,
      diff_summary: "diff"
    )

    expect(mailer).to have_received(:send_mail).with(
      email: "api@example.com",
      template_key: "notify_new_template_version_published",
      subject_i18n_params: hash_including(:template_label, :version_date),
      subject_key: "notify_template_version_action_required"
    )
  end

  it "sends api key status change email only when notification email exists" do
    jurisdiction = instance_double("Jurisdiction", qualified_name: "Jur")
    api_key =
      instance_double(
        "ExternalApiKey",
        jurisdiction: jurisdiction,
        notification_email: nil
      )
    mailer.notify_api_key_status_change(api_key, :revoked)
    expect(mailer).not_to have_received(:send_mail)

    api_key2 =
      instance_double(
        "ExternalApiKey",
        jurisdiction: jurisdiction,
        notification_email: "n@example.com"
      )
    mailer.notify_api_key_status_change(api_key2, :expiring, 5)
    expect(mailer).to have_received(:send_mail).with(
      email: "n@example.com",
      template_key: "notify_api_key_status_change",
      subject_i18n_params:
        hash_including(:jurisdiction_name, :status, :interval)
    )
  end

  it "labels winter API key revocations as Pacific Time rather than MST" do
    mailer.instance_variable_set(:@status, :revoked)
    mailer.instance_variable_set(:@jurisdiction_name, "Example jurisdiction")
    mailer.instance_variable_set(
      :@external_api_key,
      ExternalApiKey.new(
        name: "Example key",
        connecting_application: "Example application",
        revoked_at: Time.iso8601("2027-01-15T20:00:00Z")
      )
    )

    html =
      mailer.render_to_string(
        template: "permit_hub_mailer/notify_api_key_status_change",
        layout: false
      )
    expect(html).to include("January 15, 2027 01:00 PM Pacific Time")
    expect(html).not_to include("MST")
  end

  it "uses STI class specific subject for submission contact confirmations" do
    submission_contact =
      instance_double(
        "ApplicationSubmissionContact",
        email: "submission@example.com",
        confirmation_subject_key: "submission_contact_confirm"
      )
    project_meeting_contact =
      instance_double(
        "MeetingSubmissionContact",
        email: "meeting@example.com",
        confirmation_subject_key: "project_meeting_contact_confirm"
      )
    property_information_contact =
      instance_double(
        "PropertyInformationSubmissionContact",
        email: "property-info@example.com",
        confirmation_subject_key: "property_information_contact_confirm"
      )

    mailer.submission_contact_confirm(submission_contact)
    mailer.submission_contact_confirm(project_meeting_contact)
    mailer.submission_contact_confirm(property_information_contact)

    expect(mailer).to have_received(:send_mail).with(
      email: "submission@example.com",
      template_key: "submission_contact_confirm",
      subject_key: "submission_contact_confirm"
    )
    expect(mailer).to have_received(:send_mail).with(
      email: "meeting@example.com",
      template_key: "submission_contact_confirm",
      subject_key: "project_meeting_contact_confirm"
    )
    expect(mailer).to have_received(:send_mail).with(
      email: "property-info@example.com",
      template_key: "submission_contact_confirm",
      subject_key: "property_information_contact_confirm"
    )
  end

  it "reminds reviewer and resource update" do
    contact =
      instance_double(
        "SubmissionContact",
        email: "r@example.com",
        jurisdiction: instance_double("Jurisdiction")
      )
    mailer.remind_reviewer(contact, [instance_double("PermitApplication")])

    allow(Resource).to receive(:where).and_return([])
    jurisdiction = instance_double("Jurisdiction")
    mailer.remind_resource_update(confirmed_user, jurisdiction, ["id-1"])

    expect(mailer).to have_received(:send_mail).with(
      email: "r@example.com",
      template_key: "remind_reviewer"
    )
    expect(mailer).to have_received(:send_mail).with(
      email: confirmed_user.email,
      template_key: "remind_resource_update"
    )
  end

  describe "#send_step_code_report_to_jurisdiction" do
    it "labels the winter shared date as Pacific Time rather than MST" do
      travel_to(Time.iso8601("2027-01-15T20:00:00Z")) do
        mailer.instance_variable_set(
          :@step_code,
          instance_double("StepCode", full_address: nil, reference_number: nil)
        )
        mailer.instance_variable_set(
          :@jurisdiction,
          instance_double(
            "Jurisdiction",
            qualified_name: "Example jurisdiction"
          )
        )
        mailer.instance_variable_set(
          :@sender_user,
          User.new(
            first_name: "Example",
            last_name: "User",
            email: "example@example.test"
          )
        )
        mailer.instance_variable_set(
          :@report_document,
          instance_double("ReportDocument", file_name: "report.pdf")
        )

        html =
          mailer.render_to_string(
            template: "permit_hub_mailer/send_step_code_report_to_jurisdiction",
            layout: false
          )
        expect(html).to include("January 15, 2027 at 01:00 PM Pacific Time")
        expect(html).not_to include("MST")
      end
    end

    it "raises when report document has no file attached" do
      report_document = instance_double("ReportDocument", id: "rd-1", file: nil)

      expect do
        mailer.send_step_code_report_to_jurisdiction(
          report_document: report_document,
          step_code: instance_double("StepCode", title: "Title"),
          recipient_email: "to@example.com",
          jurisdiction: instance_double("Jurisdiction", qualified_name: "Jur"),
          sender_user: confirmed_user
        )
      end.to raise_error(/Unable to attach report file/)
    end

    it "attaches the report file and sends mail" do
      attachment_io = StringIO.new("abc".encode("UTF-8"))
      attachment = instance_double("Shrine::UploadedFile")
      allow(attachment).to receive(:download).and_return(attachment_io)
      allow(attachment).to receive(:metadata).and_return(
        { "filename" => "report.pdf" }
      )
      allow(attachment).to receive(:size).and_return(3)

      report_document =
        instance_double(
          "ReportDocument",
          id: "rd-2",
          file: attachment,
          file_name: "report.pdf"
        )

      allow(mailer).to receive(:attachments).and_return({})

      mailer.send_step_code_report_to_jurisdiction(
        report_document: report_document,
        step_code: instance_double("StepCode", title: nil),
        recipient_email: "to@example.com",
        jurisdiction: instance_double("Jurisdiction", qualified_name: "Jur"),
        sender_user: confirmed_user
      )

      expect(mailer.attachments).to include("report.pdf")
      expect(mailer).to have_received(:send_mail).with(
        email: "to@example.com",
        template_key: "send_step_code_report_to_jurisdiction",
        subject_i18n_params: hash_including(:jurisdiction_name)
      )
    end
  end

  it "does nothing when adding attachment with no file" do
    allow(mailer).to receive(:attachments).and_return({})
    mailer.send(:add_attachment, double("FileUploadAttachment", file: nil))
    expect(mailer.attachments).to eq({})
  end
end
