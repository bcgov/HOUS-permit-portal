class NotificationService
  def self.reset_user_feed_last_read(user_id)
    mf = SimpleFeed.user_feed.activity(user_id)
    mf.reset_last_read
  end

  def self.total_page_count(total_count)
    (total_count.to_f / (ENV["NOTIFICATION_FEED_PER_PAGE"] || 5).to_f || 5).ceil
  end

  def self.user_feed_for(user_id, page)
    uf = SimpleFeed.user_feed.activity(user_id)

    user_feed_items = uf.paginate(page: page.to_i || 1, reset_last_read: false)

    {
      feed_items:
        user_feed_items.map do |f|
          OpenStruct.new(
            JSON.parse(f.value, symbolize_names: true).merge({ at: f.at })
          )
        end,
      total_pages: total_page_count(uf.total_count),
      feed_object: uf
    }
  end

  def self.publish_to_user_feeds(notification_user_hash)
    # Please provide a notification_user_hash where the keys are the users to send to
    # and the values are the user specific notification data

    user_ids_to_publish_to = notification_user_hash.keys

    # send this to the redis store
    # push to specific users
    # we need to calculate page metadata for each user individually
    payloads = {}
    user_ids_to_publish_to.each do |user_id|
      # Create a new event for each user with their respective notification_data
      event =
        SimpleFeed::Event.new(notification_user_hash[user_id].to_json, Time.now)

      # Get the user's feed and store the event
      activity = SimpleFeed.user_feed.activity(user_id)
      activity.store(event: event)
      payloads[user_id] = {
        domain: Constants::Websockets::Events::Notification::DOMAIN,
        event_type: Constants::Websockets::Events::Notification::TYPES[:update],
        data: notification_user_hash[user_id],
        meta: {
          total_pages:
            total_page_count(
              # The result type may be a number or a hash of numbers depending on the number of users being notified
              activity_metadata(user_id, activity, :total_count)
            ),
          unread_count: activity_metadata(user_id, activity, :unread_count),
          last_read_at: activity_metadata(user_id, activity, :last_read)
        }
      }
    end
    WebsocketBroadcaster.push_user_payloads(payloads)
  end

  def self.publish_new_template_version_publish_event(template_version)
    # Respect notification_scope: silent publishes skip all notifications.
    return if template_version.notification_scope_silent?

    requirement_template = template_version.requirement_template

    change_type =
      TemplateVersioningService.determine_change_type(template_version)
    diff_summary =
      TemplateVersioningService.diff_summary_for_notification(template_version)

    available_jurisdiction_ids =
      available_jurisdiction_ids_for(requirement_template)

    disabled_jurisdiction_ids =
      template_version
        .jurisdiction_template_version_customizations
        .live
        .where(disabled: true)
        .distinct
        .pluck(:jurisdiction_id)

    manager_query =
      User
        .joins(:preference)
        .where(role: %i[review_manager regional_review_manager])
        .where(
          users: {
            preferences: {
              enable_in_app_new_template_version_publish_notification: true
            }
          }
        )

    if available_jurisdiction_ids.present?
      manager_query =
        manager_query
          .joins(:jurisdiction_memberships)
          .where(
            jurisdiction_memberships: {
              jurisdiction_id: available_jurisdiction_ids
            }
          )
          .distinct
    end

    if disabled_jurisdiction_ids.any?
      manager_query =
        manager_query
          .joins(:jurisdiction_memberships)
          .where.not(
            jurisdiction_memberships: {
              jurisdiction_id: disabled_jurisdiction_ids
            }
          )
          .distinct
    end

    filtered_manager_ids = manager_query.pluck(:id)
    scoped_manager_ids = targeted_manager_ids_for_publish(template_version)
    manager_ids = scoped_manager_ids & filtered_manager_ids

    relevant_permit_applications =
      with_application_message_recipient(
        PermitApplication.kept.select(<<~SQL.squish)
          DISTINCT ON (application_message_users.id)
            permit_applications.*,
            application_message_users.id AS notification_recipient_id
        SQL
      )
        .joins(:template_version)
        .where(
          template_versions: {
            requirement_template_id: template_version.requirement_template_id
          },
          status: PermitApplication.draft_statuses,
          preferences: {
            enable_in_app_new_template_version_publish_notification: true
          }
        )
        .order(
          "application_message_users.id, permit_applications.updated_at DESC"
        )

    notification_contact_hash =
      relevant_permit_applications.each_with_object(
        {}
      ) do |permit_application, hash|
        recipient_id =
          permit_application.attributes["notification_recipient_id"]
        next if recipient_id.blank?

        hash[recipient_id] = template_version.publish_event_notification_data(
          permit_application
        )
      end

    notification_manager_hash =
      manager_ids.each_with_object({}) do |manager_id, hash|
        hash[manager_id] = template_version.publish_event_notification_data
      end

    notification_hash = {
      **notification_manager_hash,
      **notification_contact_hash
    }

    if notification_hash.any?
      NotificationPushJob.perform_async(notification_hash)
    end

    # Submitters still receive the in-app draft warning, but this
    # email is written for jurisdiction managers and API partners.
    user_ids = manager_ids
    users_with_email_enabled =
      User
        .includes(:jurisdictions)
        .joins(:preference)
        .where(id: user_ids)
        .where(
          preferences: {
            enable_email_new_template_version_publish_notification: true
          }
        )
        .index_by(&:id)

    notification_hash.each do |user_id, notification_data|
      user = users_with_email_enabled[user_id]
      next unless user

      jurisdiction = user.manager? ? user.jurisdictions.first : nil

      PermitHubMailer.notify_new_template_version_published(
        template_version,
        user,
        jurisdiction: jurisdiction,
        change_type: change_type,
        diff_summary: diff_summary
      ).deliver_later
    end

    # Send emails to ExternalApiKey recipients for API-enabled jurisdictions
    send_external_api_key_notifications(
      template_version,
      available_jurisdiction_ids,
      disabled_jurisdiction_ids,
      change_type: change_type,
      diff_summary: diff_summary
    )
  end

  # ── Draft notification methods ────────────────────────────────────────

  # Notifies invited previewers when a draft version is shared for review.
  # Low noise: only the invited users receive this notification.
  def self.publish_draft_shared_event(template_version)
    return unless template_version.draft?

    previewer_ids =
      template_version.template_version_previews.kept.pluck(:previewer_id)
    return if previewer_ids.blank?

    notification_data = {
      "id" => SecureRandom.uuid,
      "action_type" => "draft_shared_for_review",
      "action_text" =>
        "You've been invited to preview a draft template: #{template_version.label}",
      "object_data" => {
        "template_version_id" => template_version.id,
        "requirement_template_id" => template_version.requirement_template_id
      }
    }

    notification_hash =
      previewer_ids.each_with_object({}) do |user_id, hash|
        hash[user_id] = notification_data
      end

    NotificationPushJob.perform_async(notification_hash)
  end

  # Sends advance notice to jurisdictions when a template version is scheduled.
  # Only notifies jurisdictions that currently use this template (via customizations
  # on the published version). Opt-in: caller decides whether to trigger this.
  def self.publish_version_scheduled_event(template_version)
    return unless template_version.scheduled?

    manager_ids = targeted_manager_ids_for_publish(template_version)
    return if manager_ids.blank?

    notification_data = {
      "id" => SecureRandom.uuid,
      "action_type" => "template_version_scheduled",
      "action_text" =>
        "A new version of #{template_version.requirement_template.nickname} is scheduled for #{template_version.version_date}.",
      "object_data" => {
        "template_version_id" => template_version.id,
        "requirement_template_id" => template_version.requirement_template_id,
        "version_date" => template_version.version_date.to_s,
        "change_notes" => template_version.change_notes
      }
    }

    notification_hash =
      manager_ids.each_with_object({}) do |manager_id, hash|
        hash[manager_id] = notification_data
      end

    NotificationPushJob.perform_async(notification_hash)
  end

  # Sends differentiated template update emails to ExternalApiKey contacts
  # for all API-enabled jurisdictions that have access to this template.
  def self.send_external_api_key_notifications(
    template_version,
    available_jurisdiction_ids,
    disabled_jurisdiction_ids,
    change_type:,
    diff_summary:
  )
    api_jurisdictions = Jurisdiction.where(external_api_state: "j_on")

    if available_jurisdiction_ids.present?
      api_jurisdictions =
        api_jurisdictions.where(id: available_jurisdiction_ids)
    end

    if disabled_jurisdiction_ids.any?
      api_jurisdictions =
        api_jurisdictions.where.not(id: disabled_jurisdiction_ids)
    end

    api_jurisdictions.find_each do |jurisdiction|
      active_keys =
        jurisdiction
          .external_api_keys
          .where(revoked_at: nil)
          .where("expired_at IS NULL OR expired_at > ?", Time.current)
          .where.not(notification_email: [nil, ""])

      active_keys.each do |api_key|
        PermitHubMailer.notify_external_api_key_template_update(
          template_version,
          api_key,
          change_type: change_type,
          diff_summary: diff_summary
        ).deliver_later
      end
    end
  end

  # Returns jurisdiction IDs that have access to this template,
  # or nil if the template is globally available.
  def self.available_jurisdiction_ids_for(requirement_template)
    if requirement_template.available_globally
      nil
    else
      requirement_template.jurisdiction_requirement_templates.pluck(
        :jurisdiction_id
      )
    end
  end

  def self.publish_customization_update_event(customization, change: nil)
    throttle_key =
      "customization_update_notification:" \
        "#{customization.jurisdiction_id}:#{customization.template_version_id}"

    throttle_acquired =
      Rails.cache.write(
        throttle_key,
        true,
        expires_in: 2.hours,
        unless_exist: true
      )

    return unless throttle_acquired

    notification_user_hash =
      customization_draft_recipient_ids(
        customization,
        for_elective_change: change.present?
      ).each_with_object({}) do |recipient_id, hash|
        hash[recipient_id] = customization.update_event_notification_data(
          change
        )
      end

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.customization_draft_recipient_ids(
    customization,
    for_elective_change: false
  )
    template_version = customization.template_version
    jurisdiction_id = customization.jurisdiction_id
    scope =
      with_application_message_recipient(
        PermitApplication.kept.left_joins(:permit_project)
      ).where(
        status: PermitApplication.draft_statuses,
        preferences: {
          enable_in_app_customization_update_notification: true
        }
      ).where(
        Arel.sql(
          "COALESCE(permit_projects.jurisdiction_id, permit_applications.jurisdiction_id) = ?"
        ),
        jurisdiction_id
      )

    scope =
      if for_elective_change
        scope.where(
          template_version_id: customization.template_version_id,
          permit_projects: {
            sandbox_id: customization.sandbox_id
          }
        )
      else
        scope.joins(:template_version).where(
          template_versions: {
            requirement_template_id: template_version.requirement_template_id
          }
        )
      end

    scope.pluck("application_message_users.id").uniq
  end

  # The submitter membership is the application contact, plus the user who
  # submitted the latest version. One row per user.
  def self.with_application_message_recipient(scope)
    scope.joins(<<~SQL.squish)
      LEFT JOIN project_memberships submitter_memberships
        ON submitter_memberships.id = permit_applications.submitter_membership_id
      LEFT JOIN LATERAL (
        SELECT submitted_by_id
        FROM submission_versions
        WHERE submission_versions.permit_application_id = permit_applications.id
          AND submission_versions.submitted_by_id IS NOT NULL
        ORDER BY submission_versions.created_at DESC, submission_versions.id DESC
        LIMIT 1
      ) latest_submission ON TRUE
      INNER JOIN users application_message_users
        ON application_message_users.id = submitter_memberships.user_id
        OR application_message_users.id = latest_submission.submitted_by_id
      INNER JOIN preferences
        ON preferences.user_id = application_message_users.id
    SQL
  end

  def self.publish_permit_collaboration_assignment_event(permit_collaboration)
    user = permit_collaboration.collaborator&.user
    return unless user&.preference&.enable_in_app_collaboration_notification

    notification_user_hash = {
      user.id => permit_collaboration.collaboration_assignment_notification_data
    }

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.publish_permit_collaboration_unassignment_event(permit_collaboration)
    collaborator_user_id = permit_collaboration.collaborator.user_id

    notification_user_hash = {
      collaborator_user_id =>
        permit_collaboration.collaboration_unassignment_notification_data
    }

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.publish_project_collaboration_assignment_event(
    permit_project_collaboration
  )
    user = permit_project_collaboration.collaborator&.user
    return unless user&.preference&.enable_in_app_collaboration_notification

    notification_user_hash = {
      user.id =>
        permit_project_collaboration.collaboration_assignment_notification_data
    }

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.publish_project_collaboration_unassignment_event(
    permit_project_collaboration
  )
    user = permit_project_collaboration.collaborator&.user
    return unless user&.preference&.enable_in_app_collaboration_notification

    notification_user_hash = {
      user.id =>
        permit_project_collaboration.collaboration_unassignment_notification_data
    }

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.publish_project_membership_invitation_event(project_membership)
    return if project_membership.invited_email.blank?

    users =
      User
        .kept
        .submitter
        .where.not(confirmed_at: nil)
        .includes(:preference)
        .where("LOWER(email) = ?", project_membership.invited_email.downcase)

    notification_data = {
      "id" => SecureRandom.uuid,
      "action_type" =>
        Constants::NotificationActionTypes::PROJECT_MEMBERSHIP_INVITATION,
      "action_text" =>
        I18n.t(
          "notification.project_membership.invitation_notification",
          inviter_name: project_membership.invited_by&.name,
          project_title: project_membership.permit_project.title
        ),
      "object_data" => {
        "permit_project_id" => project_membership.permit_project_id
      }
    }

    notification_user_hash =
      users.each_with_object({}) do |user, hash|
        if user.preference &&
             !user.preference.enable_in_app_collaboration_notification
          next
        end

        hash[user.id] = notification_data
      end

    return if notification_user_hash.empty?

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.publish_permit_block_status_ready_event(permit_block_status)
    unless permit_block_status.ready? && permit_block_status.block_exists?
      return
    end

    notification_user_hash = {}

    permit_block_status.users_to_notify_status_ready.each do |user|
      next unless user.preference&.enable_in_app_collaboration_notification

      notification_user_hash[
        user.id
      ] = permit_block_status.status_ready_notification_data
    end

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.publish_step_code_report_generated_event(report_document)
    step_code = report_document.step_code
    return if step_code.blank?

    # Members who can open the application, plus the Step Code creator.
    user_ids = []
    if step_code.permit_application.present?
      user_ids.concat(
        application_recipients(
          step_code.permit_application,
          :view_application?
        ).map(&:id)
      )
    end

    creator_id = step_code.creator_id
    user_ids << creator_id if creator_id.present?

    notification_user_hash =
      User
        .where(id: user_ids)
        .includes(:preference)
        .each_with_object({}) do |user, hash|
          unless user.preference&.enable_in_app_step_code_report_notification
            next
          end

          hash[
            user.id
          ] = report_document.report_generated_event_notification_data
        end

    unless notification_user_hash.empty?
      NotificationPushJob.perform_async(notification_user_hash)
    end
  end

  def self.publish_pre_check_submitted_event(pre_check)
    return if pre_check.blank? || pre_check.creator_id.blank?

    preference = pre_check.creator&.preference
    notification_user_hash = {}
    if preference&.enable_in_app_pre_check_submitted_notification
      notification_user_hash[
        pre_check.creator_id
      ] = pre_check.submission_event_notification_data
    end

    unless notification_user_hash.empty?
      NotificationPushJob.perform_async(notification_user_hash)
    end

    if preference&.enable_email_pre_check_submitted_notification
      PermitHubMailer.notify_pre_check_submitted(pre_check).deliver_later
    end
  end

  def self.publish_pre_check_completed_event(pre_check)
    return if pre_check.blank? || pre_check.creator_id.blank?

    preference = pre_check.creator&.preference
    notification_user_hash = {}
    if preference&.enable_in_app_pre_check_completed_notification
      notification_user_hash[
        pre_check.creator_id
      ] = pre_check.completed_event_notification_data
    end

    unless notification_user_hash.empty?
      NotificationPushJob.perform_async(notification_user_hash)
    end

    if preference&.enable_email_pre_check_completed_notification
      PermitHubMailer.notify_pre_check_completed(pre_check).deliver_later
    end
  end

  def self.publish_application_submission_event(permit_application)
    notification_user_hash = {}

    application_recipients(
      permit_application,
      :submit_application?
    ).each do |user|
      if user.preference&.enable_in_app_application_submission_notification
        notification_user_hash[
          user.id
        ] = permit_application.submit_event_notification_data
      end

      if user.preference&.enable_email_application_submission_notification
        PermitHubMailer.notify_submitter_application_submitted(
          permit_application,
          user
        )&.deliver_later
      end
    end

    permit_application
      .confirmed_submission_contacts
      .each do |submission_contact|
      PermitHubMailer.notify_reviewer_application_received(
        submission_contact,
        permit_application
      ).deliver_later
    end

    unless notification_user_hash.empty?
      NotificationPushJob.perform_async(notification_user_hash)
    end
  end

  def self.publish_application_revisions_request_event(permit_application)
    notification_user_hash = {}

    application_recipients(
      permit_application,
      :edit_application?
    ).each do |user|
      if user.preference&.enable_in_app_application_revisions_request_notification
        notification_user_hash[
          user.id
        ] = permit_application.revisions_request_event_notification_data
      end

      if user.preference&.enable_email_application_revisions_request_notification
        PermitHubMailer.notify_application_revisions_requested(
          permit_application,
          user
        )&.deliver_later
      end
    end

    unless notification_user_hash.empty?
      NotificationPushJob.perform_async(notification_user_hash)
    end
  end

  # Full and Expanded members, plus this application's contact and the user
  # who submitted the latest version. Each user is included once.
  def self.application_recipients(permit_application, check)
    extras = permit_application.application_message_recipients
    project = permit_application.permit_project
    return extras unless project

    recipients = project.members_who(check).includes(:preference).to_a
    extras.each do |user|
      next if recipients.any? { |existing| existing.id == user.id }

      recipients << user
    end
    recipients
  end

  def self.publish_applications_added_event(
    permit_project,
    applications,
    note_body
  )
    return if applications.blank?
    created_by_jurisdiction =
      applications.all? do |application|
        application.created_by_type == "Jurisdiction"
      end
    return unless created_by_jurisdiction

    notification_user_hash = {}
    permit_project
      .project_memberships
      .where(contact_designation: %i[primary alternate])
      .includes(:user)
      .each do |membership|
        user = membership.user
        next if user.blank?

        preference = user.preference
        if preference&.enable_in_app_applications_added_notification
          notification_user_hash[
            user.id
          ] = applications_added_notification_data(
            permit_project,
            applications,
            note_body
          )
        end

        if preference&.enable_email_applications_added_notification
          PermitHubMailer.notify_applications_added(
            permit_project,
            applications,
            note_body,
            user
          )&.deliver_later
        end
      end

    return if notification_user_hash.empty?

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.applications_added_notification_data(
    permit_project,
    applications,
    note_body
  )
    note = Note.plain_body(note_body)
    jurisdiction_name =
      applications.map(&:jurisdiction_name).compact.uniq.join(", ")
    action_text =
      I18n.t(
        "notification.permit_application.applications_added_notification",
        jurisdiction_name: jurisdiction_name,
        count: applications.size,
        applications:
          applications
            .map { |application| application_added_label(application) }
            .join(", ")
      )
    if note.present?
      action_text = [
        action_text,
        I18n.t(
          "notification.permit_application.applications_added_message",
          note: note
        )
      ].join(" ")
    end

    object_data = {
      "permit_project_id" => permit_project.id,
      "applications" =>
        applications.map do |application|
          {
            "id" => application.id,
            "number" => application.number,
            "nickname" => application.nickname
          }
        end
    }
    object_data["note"] = note if note.present?

    {
      "id" => SecureRandom.uuid,
      "action_type" => Constants::NotificationActionTypes::APPLICATIONS_ADDED,
      "action_text" => action_text,
      "object_data" => object_data
    }
  end

  def self.application_added_label(application)
    number = application.number.presence || application.id
    nickname = application.nickname.presence
    nickname ? "#{number} (#{nickname})" : number.to_s
  end

  private_class_method :applications_added_notification_data,
                       :application_added_label

  def self.publish_review_started_event(permit_application)
    notification_user_hash = {}

    permit_application.application_message_recipients.each do |user|
      preference = user.preference
      if preference&.enable_in_app_application_view_notification
        notification_user_hash[
          user.id
        ] = permit_application.review_started_event_notification_data
      end
      if preference&.enable_email_application_view_notification
        PermitHubMailer.notify_review_started(
          permit_application,
          user
        ).deliver_later
      end
    end

    return if notification_user_hash.empty?

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.publish_file_upload_failed_event(file_attachment, file_name: nil)
    return if file_attachment.blank?

    # Determine the users to notify based on the attached_to relationship
    users_to_notify = determine_file_owner(file_attachment)
    return if users_to_notify.blank?

    # Ensure users_to_notify is an array
    users_to_notify = [users_to_notify] unless users_to_notify.is_a?(Array)

    notification_user_hash = {}
    users_to_notify.each do |user|
      next if user.blank?
      next unless user.preference&.enable_in_app_file_upload_failed_notification

      notification_user_hash[
        user.id
      ] = file_attachment.upload_failed_notification_data(file_name)
    end

    return if notification_user_hash.empty?
    NotificationPushJob.perform_async(notification_user_hash)
  end

  # Determines the owner/uploader of a file attachment for notification purposes
  def self.determine_file_owner(file_attachment)
    attached_to = file_attachment.attached_to
    return nil if attached_to.blank?

    case attached_to
    when PermitApplication
      application_recipients(attached_to, :edit_application?)
    when RequirementBlock
      # For requirement blocks, notify all super admins
      User.where(role: :super_admin).to_a
    when Resource
      attached_to.jurisdiction.managers
    else
      # Try common patterns
      user =
        attached_to.try(:submitter) || attached_to.try(:creator) ||
          attached_to.try(:user) || attached_to.try(:owner)
      user ? [user] : nil
    end
  end

  def self.publish_release_note_publish_event(release_note, audience = nil)
    return unless release_note&.published?

    recipient_ids = release_note_publish_recipients(audience).pluck(:id)

    return if recipient_ids.blank?

    notification_data = release_note.publish_event_notification_data

    notification_user_hash =
      recipient_ids.each_with_object({}) do |user_id, hash|
        hash[user_id] = notification_data
      end

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.publish_resource_reminder_event(jurisdiction, resource_ids)
    all_managers = jurisdiction.managers

    return if all_managers.empty?

    notification_user_hash = {}

    notification_data =
      Resource.resource_reminder_notification_data(
        jurisdiction.id,
        resource_ids
      )

    all_managers.each do |manager|
      if manager.preference&.enable_in_app_resource_reminder_notification
        notification_user_hash[manager.id] = notification_data
      end

      if manager.preference&.enable_email_resource_reminder_notification
        PermitHubMailer.remind_resource_update(
          manager,
          jurisdiction,
          resource_ids
        ).deliver_later
      end
    end

    unless notification_user_hash.empty?
      NotificationPushJob.perform_async(notification_user_hash)
    end
  end

  # Primary and alternate project contacts, plus whoever created the meeting.
  # A person in both groups is included once. except drops one user, such as
  # the author of a meeting note.
  def self.publish_project_meeting_note_added_event(project_meeting, note)
    deliver_project_meeting_notifications(
      project_meeting,
      email_preference: :enable_email_project_meeting_note_added_notification,
      in_app_preference: :enable_in_app_project_meeting_note_added_notification,
      notification_data:
        project_meeting.note_added_event_notification_data(note),
      except: note.user
    ) do |user|
      PermitHubMailer.notify_project_meeting_note_added(
        project_meeting,
        note,
        user
      ).deliver_later
    end
  end

  def self.publish_project_meeting_submitted_event(project_meeting)
    deliver_project_meeting_notifications(
      project_meeting,
      email_preference: :enable_email_project_meeting_submitted_notification,
      in_app_preference: :enable_in_app_project_meeting_submitted_notification,
      notification_data: project_meeting.submitted_event_notification_data
    ) do |user|
      PermitHubMailer.notify_project_meeting_submitted(
        project_meeting,
        user
      ).deliver_later
    end
  end

  def self.publish_project_meeting_request_received_event(project_meeting)
    jurisdiction = project_meeting.jurisdiction

    jurisdiction.confirmed_project_meeting_contacts.each do |contact|
      PermitHubMailer.notify_project_meeting_submitted_to_jurisdiction(
        project_meeting,
        contact.email
      ).deliver_later
    end
  end

  def self.publish_property_information_request_received_event(project_meeting)
    return unless project_meeting.request_property_information?

    jurisdiction = project_meeting.jurisdiction
    return unless jurisdiction&.property_information_requests_enabled?

    jurisdiction.confirmed_property_information_contacts.each do |contact|
      PermitHubMailer.notify_property_information_requested(
        project_meeting,
        contact.email
      ).deliver_later
    end
  end

  def self.publish_project_meeting_scheduled_event(project_meeting)
    deliver_project_meeting_notifications(
      project_meeting,
      email_preference: :enable_email_project_meeting_scheduled_notification,
      in_app_preference: :enable_in_app_project_meeting_scheduled_notification,
      notification_data: project_meeting.scheduled_event_notification_data
    ) do |user|
      PermitHubMailer.notify_project_meeting_scheduled(
        project_meeting,
        user
      ).deliver_later
    end

    project_meeting
      .jurisdiction
      .confirmed_project_meeting_contacts
      .each do |contact|
      PermitHubMailer.notify_project_meeting_scheduled_to_jurisdiction(
        project_meeting,
        contact.email
      ).deliver_later
    end
  end

  def self.publish_project_meeting_rescheduled_event(project_meeting)
    deliver_project_meeting_notifications(
      project_meeting,
      email_preference: :enable_email_project_meeting_rescheduled_notification,
      in_app_preference:
        :enable_in_app_project_meeting_rescheduled_notification,
      notification_data: project_meeting.rescheduled_event_notification_data
    ) do |user|
      PermitHubMailer.notify_project_meeting_rescheduled(
        project_meeting,
        user
      ).deliver_later
    end

    project_meeting
      .jurisdiction
      .confirmed_project_meeting_contacts
      .each do |contact|
      PermitHubMailer.notify_project_meeting_rescheduled_to_jurisdiction(
        project_meeting,
        contact.email
      ).deliver_later
    end
  end

  def self.deliver_project_meeting_notifications(
    project_meeting,
    email_preference:,
    in_app_preference:,
    notification_data:,
    except: nil
  )
    notification_user_hash = {}

    project_meeting_recipients(project_meeting, except: except).each do |user|
      preference = user.preference
      next if preference.blank?

      if preference.public_send(in_app_preference)
        notification_user_hash[user.id] = notification_data
      end

      yield user if preference.public_send(email_preference)
    end

    return if notification_user_hash.empty?

    NotificationPushJob.perform_async(notification_user_hash)
  end

  def self.project_meeting_recipients(project_meeting, except: nil)
    excluded_id = except&.id
    recipients = []
    project_meeting
      .permit_project
      .project_memberships
      .where(contact_designation: %i[primary alternate])
      .includes(user: :preference)
      .each do |membership|
        user = membership.user
        next if user.blank? || user.id == excluded_id
        next if recipients.any? { |existing| existing.id == user.id }

        recipients << user
      end

    creator = project_meeting.requested_by
    if creator.present? && creator.id != excluded_id &&
         recipients.none? { |existing| existing.id == creator.id }
      recipients << creator
    end

    recipients
  end

  def self.release_note_publish_recipients(audience)
    users =
      User
        .kept
        .joins(:preference)
        .where(
          preferences: {
            enable_in_app_release_note_publish_notification: true
          }
        )

    audience_key = audience.to_s.presence || "all_users"
    unless ReleaseNote::NOTIFICATION_AUDIENCES.include?(audience_key)
      return users.none
    end

    case audience_key
    when "none"
      users.none
    when "submitters"
      users.submitter
    when "staff"
      users.where.not(role: :submitter)
    else
      users
    end
  end

  private_class_method :determine_file_owner
  private_class_method :send_external_api_key_notifications
  private_class_method :available_jurisdiction_ids_for
  private_class_method :release_note_publish_recipients
  private_class_method :deliver_project_meeting_notifications
  private_class_method :project_meeting_recipients
  private_class_method :with_application_message_recipient

  # Determines which review managers to notify based on the template version's
  # notification_scope. This is the core targeting logic.
  #
  # - all_jurisdictions (default): All managers with the notification preference enabled.
  # - specific_jurisdictions: Only managers belonging to the jurisdictions listed
  #   in notified_jurisdiction_ids. This is for targeted fixes (e.g., a typo
  #   reported by one jurisdiction -- only notify them, not everyone).
  # - silent: Returns empty (caller should skip notifications entirely).
  def self.targeted_manager_ids_for_publish(template_version)
    return [] if template_version.notification_scope_silent?

    base_query =
      User
        .joins(:preference)
        .where(role: %i[review_manager regional_review_manager])
        .where(
          users: {
            preferences: {
              enable_in_app_new_template_version_publish_notification: true
            }
          }
        )

    if template_version.notification_scope_specific_jurisdictions?
      target_jurisdiction_ids = template_version.notified_jurisdiction_ids || []
      return [] if target_jurisdiction_ids.blank?

      # Only notify managers who belong to the targeted jurisdictions
      base_query
        .joins(:jurisdictions)
        .where(jurisdictions: { id: target_jurisdiction_ids })
        .distinct
        .pluck(:id)
    else
      # all_jurisdictions (default): notify all managers with the preference enabled
      base_query.pluck(:id)
    end
  end

  private_class_method :targeted_manager_ids_for_publish

  # this is just a wrapper around the activity's metadata methods
  # since in the case of a single instance it returns a specific return type (eg. Integer)
  # but in the case of multiple user_ids the activity is a hash object
  def self.activity_metadata(user_id, activity_obj, method)
    metadata = activity_obj.send(method)
    metadata.is_a?(Hash) ? metadata[user_id] : metadata
  end

  private_class_method :activity_metadata
end
