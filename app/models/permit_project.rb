class PermitProject < ApplicationRecord
  # searchkick must be declared before Discard::Model to ensure auto-callbacks register correctly
  searchkick word_middle: %i[title full_address pid pin number owner_name]
  audited on: %i[create update], only: %i[title full_address state viewed_at]
  has_associated_audits

  include Discard::Model
  include PublicRecordable
  include PermitProjectState

  belongs_to :owner, class_name: "User", optional: true
  public_recordable user_association: :owner
  belongs_to :jurisdiction, optional: false # Direct association to Jurisdiction
  belongs_to :sandbox, optional: true
  has_many :permit_project_collaborations,
           -> { where(discarded_at: nil) },
           dependent: :destroy
  has_many :project_review_collaborators,
           through: :permit_project_collaborations,
           source: :collaborator

  has_many :permit_applications
  has_many :project_documents, dependent: :destroy
  has_many :project_meetings, dependent: :destroy
  has_many :step_codes
  has_many :collaborators, through: :permit_applications
  has_many :pinned_projects, dependent: :destroy
  has_many :pinning_users, through: :pinned_projects, source: :user
  has_many :project_memberships, dependent: :destroy
  accepts_nested_attributes_for :project_documents, allow_destroy: true

  validates :title, presence: true
  validates :number, presence: true, on: :update
  validate :sandbox_belongs_to_jurisdiction
  validate :staff_owned_live_must_be_discarded
  # Discard#undiscard uses update_attribute and skips validations.
  before_undiscard :reject_undiscard_if_staff_owned_live
  before_validation :set_default_title

  before_validation :assign_unique_number, if: -> { number.blank? }
  before_save :normalize_pid
  before_save :fetch_coordinates, if: -> { pid_changed? }
  before_destroy :destroy_retained_children

  delegate :name, to: :owner, prefix: true

  # Submitted on create and copied onto the owner membership. Not columns.
  attr_accessor :project_contact_email,
                :project_contact_phone,
                :use_profile_contact

  after_create :ensure_creator_membership!
  after_commit :reindex
  after_commit :send_state_changed_webhook, if: :state_changed_for_external_api?
  after_commit :broadcast_jurisdiction_projects_count_update,
               if: :should_broadcast_projects_count_update?

  scope :sandboxed, -> { where.not(sandbox_id: nil) }
  scope :live, -> { where(sandbox_id: nil) }
  scope :for_sandbox, ->(sandbox) { where(sandbox_id: sandbox&.id) }

  scope :with_status_counts,
        -> do
          select(
            "permit_projects.*, " +
              "(SELECT COUNT(*) FROM permit_applications pa WHERE pa.permit_project_id = permit_projects.id AND pa.discarded_at IS NULL) AS total_permits_count, " +
              "(SELECT COUNT(*) FROM permit_applications pa WHERE pa.permit_project_id = permit_projects.id AND pa.status = 0 AND pa.discarded_at IS NULL) AS new_draft_count, " +
              "(SELECT COUNT(*) FROM permit_applications pa WHERE pa.permit_project_id = permit_projects.id AND pa.status = 1 AND pa.discarded_at IS NULL) AS newly_submitted_count, " +
              "(SELECT COUNT(*) FROM permit_applications pa WHERE pa.permit_project_id = permit_projects.id AND pa.status = 2 AND pa.discarded_at IS NULL) AS in_review_count, " +
              "(SELECT COUNT(*) FROM permit_applications pa WHERE pa.permit_project_id = permit_projects.id AND pa.status = 3 AND pa.discarded_at IS NULL) AS revisions_requested_count, " +
              "(SELECT COUNT(*) FROM permit_applications pa WHERE pa.permit_project_id = permit_projects.id AND pa.status = 4 AND pa.discarded_at IS NULL) AS resubmitted_count, " +
              "(SELECT COUNT(*) FROM permit_applications pa WHERE pa.permit_project_id = permit_projects.id AND pa.status = 5 AND pa.discarded_at IS NULL) AS approved_count"
          )
        end

  def public_record?
    permit_applications.any?(&:public_record?)
  end

  def staff_owned_live?
    sandbox_id.blank? && owner&.jurisdiction_staff?
  end

  def total_permits_count
    self[:total_permits_count] || permit_applications.kept.count
  end

  def new_draft_count
    self[:new_draft_count] ||
      permit_applications.kept.where(status: :new_draft).count
  end

  def newly_submitted_count
    self[:newly_submitted_count] ||
      permit_applications.kept.where(status: :newly_submitted).count
  end

  def in_review_count
    self[:in_review_count] ||
      permit_applications.kept.where(status: :in_review).count
  end

  def revisions_requested_count
    self[:revisions_requested_count] ||
      permit_applications.kept.where(status: :revisions_requested).count
  end

  def resubmitted_count
    self[:resubmitted_count] ||
      permit_applications.kept.where(status: :resubmitted).count
  end

  def reference_number
    # To be overridden by PermitApplication using ProjectItem
    nil
  end

  def permit_type
    # To be overridden by PermitApplication using ProjectItem
    nil
  end

  def phase
    # To be implemented later
    nil
  end

  def approved_count
    self[:approved_count] ||
      permit_applications.kept.where(status: :approved).count
  end

  def active_project_meeting
    project_meetings.active.order(created_at: :desc).first
  end

  def has_active_project_meeting
    project_meetings.active.exists?
  end

  def days_in_queue
    seconds = queue_time_seconds || 0
    seconds +=
      (Time.current - queue_clock_started_at).to_i if queue_clock_started_at
    (seconds / 86400.0).floor
  end

  # Earliest submission time across all kept permit applications on this project.
  # Returns nil if no applications have been submitted yet.
  def first_application_received_at
    permit_applications.kept.map(&:submitted_at).compact.min
  end

  def update_viewed_at
    return if viewed_at.present?

    update!(viewed_at: Time.current)
  end

  def mark_as_unviewed
    return if viewed_at.blank?

    update!(viewed_at: nil)
  end

  def broadcast_jurisdiction_projects_count_update
    return unless jurisdiction.present?

    review_staff_user_ids =
      jurisdiction.users.kept.select(&:review_staff?).map(&:id)
    return if review_staff_user_ids.empty?

    WebsocketBroadcaster.push_update_to_relevant_users(
      review_staff_user_ids,
      Constants::Websockets::Events::Jurisdiction::DOMAIN,
      Constants::Websockets::Events::Jurisdiction::TYPES[
        :unviewed_projects_count_updated
      ],
      {
        jurisdiction_id: jurisdiction.id,
        sandbox_id: sandbox_id,
        unviewed_count: jurisdiction.unviewed_projects_count(sandbox: sandbox)
      }
    )
  end

  def search_data
    {
      title: title,
      full_address: full_address,
      pid: pid,
      pin: pin,
      number: number,
      owner_id: owner_id,
      owner_name: owner&.name,
      jurisdiction_id: jurisdiction_id,
      sandbox_id: sandbox_id,
      collaborator_ids: collaborators.pluck(:user_id).uniq,
      member_ids: project_memberships.where.not(user_id: nil).pluck(:user_id),
      review_collaborator_user_ids: compute_review_collaborator_user_ids,
      created_at: created_at,
      updated_at: updated_at,
      discarded: discarded_at.present?,
      state: state,
      rollup_status: rollup_status,
      inbox_rollup_status: inbox_rollup_status,
      viewed_at: viewed_at,
      enqueued_at: enqueued_at,
      has_active_project_meeting: has_active_project_meeting,
      forcasted_completion_date: forcasted_completion_date,
      requirement_template_ids:
        permit_applications
          .kept
          .includes(:requirement_template)
          .filter_map { |pa| pa.requirement_template&.id }
          .uniq,
      inbox_requirement_template_ids:
        permit_applications
          .kept
          .submitted_at_least_once
          .includes(:requirement_template)
          .filter_map { |pa| pa.requirement_template&.id }
          .uniq,
      total_permits_count: permit_applications.kept.count,
      new_draft_count: permit_applications.kept.where(status: :new_draft).count,
      newly_submitted_count:
        permit_applications.kept.where(status: :newly_submitted).count,
      in_review_count: permit_applications.kept.where(status: :in_review).count,
      revisions_requested_count:
        permit_applications.kept.where(status: :revisions_requested).count,
      resubmitted_count:
        permit_applications.kept.where(status: :resubmitted).count,
      approved_count: permit_applications.kept.where(status: :approved).count,
      queue_time_seconds: queue_time_seconds,
      queue_clock_started_at: queue_clock_started_at&.to_i
    }
  end

  # This method might no longer make sense if there can be multiple applications or item types.
  # Or it should return the primary_project_item if it's a PermitApplication.
  # def permit_application
  #   item = primary_project_item
  #   item if item.is_a?(PermitApplication)
  # end

  # TODO: Re-evaluate and re-implement search_data based on primary_project_item
  # and the possibility of multiple items of different types in the future.

  def forcasted_completion_date
    # Example implementation, to be defined by user
    Time.zone.now + 14.days
  end

  def shortened_address
    full_address.split(",").first
  end

  def recent_permit_applications(user = nil)
    return PermitApplication.none if user.nil?

    scope =
      permit_applications
        .kept
        .includes(
          :submission_versions,
          :permit_collaborations,
          :created_by,
          :template_version,
          submitter_membership: :user,
          requirement_template: :taggings
        )
        .order(updated_at: :desc)

    PermitApplicationPolicy::Scope
      .new(UserContext.new(user, sandbox), scope)
      .resolve
      .limit(3)
  end

  def project_documents(user = nil)
    # Project documents are disabled. The creator check is a closed door;
    # if the feature returns, use project access.
    base = association(:project_documents).reader
    return ProjectDocument.none if user.nil?

    return base if owner_id == user.id

    # Not the owner: return an empty result, preferring in-memory if already loaded
    base.loaded? ? [] : ProjectDocument.none
  end

  def recent_audits(user = nil)
    return [] if user.nil?

    scope =
      ApplicationAudit
        .for_permit_project(id)
        .includes(:user, :auditable)
        .order(created_at: :desc)

    scope = ApplicationAudit.visible_to_role(scope, user)
    audits = scope.limit(3).to_a
    ApplicationAudit.preload_activity_feed(audits)
    audits
  end

  # Exposed in API as +review_delegatee+ (Collaborator JSON). UI treats a single project reviewer.
  def review_delegatee
    permit_project_collaborations
      .includes(collaborator: :user)
      .first
      &.collaborator
  end

  def project_meetings_enabled?
    SiteConfiguration.project_meetings_enabled? &&
      jurisdiction&.project_meetings_enabled
  end

  # Atomically assigns the project's single review collaborator, replacing any
  # existing assignment. Re-picking the current collaborator is a no-op (no
  # notification churn). Locks existing kept rows to serialize concurrent calls.
  def assign_project_review_collaborator!(collaborator_id)
    transaction do
      existing = permit_project_collaborations.kept.lock.first

      if existing&.collaborator_id == collaborator_id
        existing
      else
        existing&.discard!

        collaboration =
          permit_project_collaborations.create!(
            collaborator_id: collaborator_id
          )

        PermitHubMailer.notify_project_review_collaboration(
          permit_project_collaboration: collaboration
        )&.deliver_later

        NotificationService.publish_project_collaboration_assignment_event(
          collaboration
        )

        collaboration
      end
    end
  end

  def unassign_project_review_collaborator!(collaborator_id)
    collaboration =
      permit_project_collaborations.find_by!(collaborator_id: collaborator_id)
    collaboration.discard!
  end

  # owner_id is the user who created the project. The column name stays so
  # other branches keep reading owner_id. It is metadata; authorization is
  # ProjectAccess.
  def creator
    owner
  end

  def creator_id
    owner_id
  end

  # Accepted members whose access passes a ProjectAccess check.
  def members_who(check)
    User.joins(:project_memberships).where(
      project_memberships: {
        permit_project_id: id,
        access: ProjectAccess.levels(check)
      }
    )
  end

  # REVIEW STAFF PROJECT MEMBER TODO: live memberships are removed because a
  # promoted submitter must not remain a member. Sandbox creator memberships
  # are left. If review staff can be members, do not drop a membership granted
  # to them as staff. staff_owned_live? still forbids a kept live project they
  # own. technical_support is jurisdiction staff, not review staff. Accept
  # does not check sandbox. The membership view wins over the inbox view.
  # ProjectAccess is membership only and policies OR a jurisdiction check, so
  # a staff member would get both. Grants are Limited and Expanded submitter
  # delegation; decide whether jurisdiction powers replace them or stack.
  def release_member!(user)
    project_memberships.find_by(user_id: user.id)&.depart!
    return if destroyed?

    if active_full_members.exists?
      return unless owner_id == user.id

      remember_user!(user)
      update!(owner: nil)
    else
      abandon_if_unattended!(user)
    end
  end

  # Account deletion of the last Full member. A submitted application is kept
  # with the project. A drafts-only project is destroyed now.
  def abandon_if_unattended!(departing_user = nil)
    return if destroyed? || orphaned? || @abandoning
    return if active_full_members.exists?

    @abandoning = true
    public_record? ? abandon_with_children!(departing_user) : destroy!
  end

  def ensure_creator_membership!
    return if owner_id.blank?

    # The owner backfill and a new project's owner row are not people changes.
    ProjectMembership.without_auditing do
      project_memberships
        .where(contact_designation: :primary)
        .where.not(user_id: owner_id)
        .update_all(
          contact_designation:
            ProjectMembership.contact_designations.fetch("none")
        )

      membership = project_memberships.find_or_initialize_by(user_id: owner_id)
      membership.access = :full
      membership.contact_designation = :primary
      membership.use_profile_contact = true if use_profile_contact
      unless use_profile_contact
        membership.project_contact_email =
          project_contact_email if project_contact_email.present?
        membership.project_contact_phone =
          project_contact_phone if project_contact_phone.present?
      end
      membership.save!
    end
  end

  private

  def active_full_members
    project_memberships.where(access: :full).where.not(user_id: nil)
  end

  def abandon_with_children!(departing_user)
    now = Time.current
    remember_user!(departing_user)
    update_columns(orphaned_at: now, discarded_at: now, updated_at: now)
    applications = PermitApplication.unscoped.where(permit_project_id: id)
    applications.find_each do |application|
      application.remember_user!(departing_user)
      next if application.discarded_at.present?

      application.update_columns(discarded_at: now, updated_at: now)
      application.reindex if application.respond_to?(:search_data)
    end
    step_codes =
      StepCode
        .unscoped
        .where(permit_project_id: id)
        .or(
          StepCode.unscoped.where(
            permit_application_id: applications.select(:id)
          )
        )
    step_codes.find_each do |step_code|
      step_code.remember_user!(departing_user)
      next if step_code.discarded_at.present?

      step_code.update_columns(discarded_at: now, updated_at: now)
    end
    reindex if respond_to?(:search_data)
  end

  # Foreign keys are RESTRICT, and Discard hides the rows abandon! kept.
  def destroy_retained_children
    applications = PermitApplication.unscoped.where(permit_project_id: id)
    application_ids = applications.pluck(:id)
    if application_ids.any?
      StepCode
        .unscoped
        .where(permit_application_id: application_ids)
        .find_each(&:destroy!)
    end
    StepCode.unscoped.where(permit_project_id: id).find_each(&:destroy!)
    applications.find_each(&:destroy!)
  end

  def send_state_changed_webhook
    payload = {
      "permit_project_id" => id,
      "state" => state,
      "state_label" =>
        Constants::ExternalApi::PROJECT_STATE_LABELS.fetch(state),
      "occurred_at" => updated_at.to_i * 1000
    }

    jurisdiction
      .active_external_api_keys
      .where(sandbox_id: sandbox_id)
      .where(api_version: "v2")
      .where.not(webhook_url: [nil, ""])
      .each do |external_api_key|
        PermitWebhookJob.perform_async(
          external_api_key.id,
          Constants::Webhooks::Events::PermitProject::STATE_CHANGED,
          payload
        )
      end
  end

  def state_changed_for_external_api?
    saved_change_to_state? &&
      permit_applications.kept.submitted_at_least_once.exists?
  end

  # Recompute the jurisdiction-wide unviewed projects badge whenever a change
  # could affect membership in the set counted by
  # Jurisdiction#unviewed_projects_count:
  #   - viewed_at transitions (mark_as_unviewed / update_viewed_at)
  #   - state transitions in/out of "draft"
  #   - discarded/undiscarded transitions
  def should_broadcast_projects_count_update?
    saved_change_to_viewed_at? || saved_change_to_state? ||
      saved_change_to_discarded_at?
  end

  def sandbox_belongs_to_jurisdiction
    return unless sandbox
    return unless jurisdiction
    return if jurisdiction.sandboxes.include?(sandbox)

    errors.add(
      :sandbox,
      I18n.t(
        "activerecord.errors.models.permit_project.attributes.sandbox.incorrect_jurisdiction"
      )
    )
  end

  def staff_owned_live_must_be_discarded
    return unless staff_owned_live?
    return if discarded?

    errors.add(
      :base,
      I18n.t(
        "activerecord.errors.models.permit_project.staff_owned_live_must_be_discarded"
      )
    )
  end

  def reject_undiscard_if_staff_owned_live
    throw :abort if staff_owned_live?
  end

  def compute_review_collaborator_user_ids
    pa_user_ids =
      PermitCollaboration
        .joins(:collaborator)
        .where(permit_application_id: permit_applications.kept.select(:id))
        .where(discarded_at: nil)
        .pluck("collaborators.user_id")

    project_user_ids =
      permit_project_collaborations.joins(:collaborator).pluck(
        "collaborators.user_id"
      )

    (pa_user_ids + project_user_ids).uniq
  end

  def normalize_pid
    self.pid = pid.delete("-") if pid.present?
  end

  def fetch_coordinates
    return if pid.blank?

    result = Wrappers::LtsaParcelMapBc.new.get_coordinates_by_pid(pid)
    if result
      self.longitude = result[:centroid].first
      self.latitude = result[:centroid].last
      self.parcel_geometry = { rings: result[:rings] }
    else
      self.latitude = nil
      self.longitude = nil
      self.parcel_geometry = nil
    end
  rescue => e
    Rails.logger.warn(
      "Failed to fetch coordinates for PID #{pid}: #{e.message}"
    )
    self.latitude = nil
    self.longitude = nil
    self.parcel_geometry = nil
  end

  def set_default_title
    self.title = title&.strip
    self.title = shortened_address if title.blank? && full_address.present?
  end

  def assign_unique_number
    return if number.present?
    return if jurisdiction.blank?

    prefix = jurisdiction.prefix
    return if prefix.blank?
    last_number =
      PermitProject
        .where("number LIKE ?", "#{prefix}-%")
        .order(Arel.sql("LENGTH(number) DESC, number DESC"))
        .limit(1)
        .pluck(:number)
        .first

    new_integer =
      if last_number
        number_parts = last_number.split("-")
        # Handles both PROJ-DDDDD and PROJ-DDDD-DDDD formats
        number_parts[1..].join.to_i + 1
      else
        1
      end

    new_number =
      format(
        "%s-%04d-%04d",
        prefix,
        new_integer / 10_000 % 10_000,
        new_integer % 10_000
      )

    # In the unlikely event of a race condition, this ensures the number is unique
    while PermitProject.exists?(number: new_number)
      number_parts = new_number.split("-")
      new_integer = number_parts[1..].join.to_i + 1
      new_number =
        format(
          "%s-%04d-%04d",
          prefix,
          new_integer / 10_000 % 10_000,
          new_integer % 10_000
        )
    end

    self.number = new_number
  end
end
