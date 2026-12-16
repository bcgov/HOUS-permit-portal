class Jurisdiction < ApplicationRecord
  extend FriendlyId
  friendly_id :qualified_name, use: :slugged
  include JurisdictionExternalApiState
  include ValidateUrlAttributes

  audited on: %i[update], only: %i[inbox_enabled]

  BASE_INCLUDES = %i[
    submission_contacts
    contacts
    jurisdiction_step_requirements
    part3_occupancy_required_steps
    jurisdiction_heating_degree_days
  ]

  include ActionView::Helpers::SanitizeHelper
  searchkick searchable: %i[
               name
               reverse_qualified_name
               qualified_name
               manager_emails
               ltsa_matcher
             ],
             word_start: %i[
               name
               reverse_qualified_name
               qualified_name
               manager_emails
               ltsa_matcher
             ],
             text_start: %i[
               name
               reverse_qualified_name
               qualified_name
               manager_emails
               ltsa_matcher
             ]

  SEARCH_DATA_FIELDS = %i[
    qualified_name
    reverse_qualified_name
    regional_district_name
    name
    type
    updated_at
    review_managers_size
    reviewers_size
    permit_applications_size
    user_ids
    inbox_enabled
    created_at
    ltsa_matcher
  ]
  SUPER_ADMIN_ADDITIONAL_DATA_FIELDS = %i[manager_emails]
  # Associations
  has_one :preference
  has_many :permit_projects
  has_many :permit_applications, through: :permit_projects
  has_many :project_meetings, through: :permit_projects
  has_many :contacts, as: :contactable, dependent: :destroy
  has_many :jurisdiction_memberships, dependent: :destroy
  has_many :jurisdiction_explainers, dependent: :destroy
  has_many :users, through: :jurisdiction_memberships
  has_many :submitter_memberships, through: :permit_applications
  has_many :submitters, through: :submitter_memberships, source: :user
  has_many :jurisdiction_requirement_templates, dependent: :destroy
  has_many :enabled_requirement_templates,
           through: :jurisdiction_requirement_templates,
           source: :requirement_template
  has_many :jurisdiction_template_version_customizations
  has_many :template_versions,
           through: :jurisdiction_template_version_customizations
  has_many :requirement_templates, through: :template_versions
  has_many :submission_contacts, dependent: :destroy
  has_many :application_submission_contacts,
           class_name: "ApplicationSubmissionContact"
  has_many :meeting_submission_contacts, class_name: "MeetingSubmissionContact"
  has_many :property_information_submission_contacts,
           class_name: "PropertyInformationSubmissionContact"
  has_many :external_api_keys, dependent: :destroy
  has_many :integration_mappings
  has_many :jurisdiction_step_requirements, dependent: :destroy
  has_many :part3_occupancy_required_steps, dependent: :destroy
  has_many :jurisdiction_heating_degree_days, dependent: :destroy
  has_many :collaborators, dependent: :destroy
  has_many :sandboxes, dependent: :destroy
  has_many :property_plan_local_jurisdictions, dependent: :destroy
  has_many :resources, dependent: :destroy
  has_many :service_partner_enrollments,
           class_name: "JurisdictionServicePartnerEnrollment",
           dependent: :destroy

  # Scopes
  scope :with_confirmed_submission_contacts,
        lambda {
          joins(:application_submission_contacts).merge(
            ApplicationSubmissionContact.confirmed
          ).distinct
        }

  validates :name, uniqueness: { scope: :locality_type, case_sensitive: false }
  validates :locality_type, presence: true
  validates :processing_time_html, length: { maximum: 140 }, allow_blank: true
  validates :key_stages_html, length: { maximum: 140 }, allow_blank: true
  validates :office_address, length: { maximum: 500 }, allow_blank: true
  validates :office_email,
            format: {
              with: URI::MailTo::EMAIL_REGEXP
            },
            allow_blank: true
  validates :office_telephone, phone: true, allow_blank: true
  validate :inbox_enabled_requires_inbox_setup
  validate :project_meetings_enabled_requires_setup
  validate :project_meetings_enabled_requires_authorization_resource
  validate :property_information_requests_enabled_requires_setup
  validate :no_duplicate_part3_occupancy_pathways

  # Validation to ensure at least one sandbox exists
  validate :must_have_one_sandbox

  # Callback to ensure default sandboxes exist
  before_validation :ensure_default_sandboxes

  before_validation :normalize_locality_type
  before_validation :normalize_name
  before_validation :normalize_office_telephone
  before_validation :set_type_based_on_locality
  before_validation :set_first_nation_flag, on: :create

  before_save :sanitize_html_fields

  after_create :create_default_step_requirements

  accepts_nested_attributes_for :contacts
  accepts_nested_attributes_for :submission_contacts,
                                allow_destroy: true,
                                reject_if:
                                  proc { |attributes|
                                    attributes["email"].blank?
                                  }

  accepts_nested_attributes_for :jurisdiction_step_requirements,
                                allow_destroy: true
  accepts_nested_attributes_for :part3_occupancy_required_steps,
                                allow_destroy: true
  accepts_nested_attributes_for :jurisdiction_heating_degree_days,
                                allow_destroy: true
  accepts_nested_attributes_for :resources, allow_destroy: true

  before_create :assign_unique_prefix

  url_validatable :website_url

  def customizations
    # Convenience method to prevent carpal tunnel syndrome
    jurisdiction_template_version_customizations
  end

  def regional_review_managers
    users&.kept&.regional_review_manager
  end

  def review_managers
    users&.kept&.review_manager
  end

  def managers
    review_managers + regional_review_managers
  end

  def project_meeting_notification_recipient_emails
    confirmed_project_meeting_contacts.pluck(:email).uniq
  end

  def property_information_notification_recipient_emails
    confirmed_property_information_contacts.pluck(:email).uniq
  end

  def manager_emails
    [
      review_managers&.pluck(:email),
      regional_review_manager_emails
    ].flatten.compact
  end

  def regional_review_manager_emails
    regional_review_managers&.pluck(:email)
  end

  def reviewers
    users&.kept&.reviewer
  end

  def assign_unique_prefix
    # Initial prefix from the first letter of the qualifier and the name
    prefix_base = "#{qualifier.first}#{name.first.capitalize}"
    prefix = prefix_base
    counter = 1

    # Loop until a unique prefix is found
    while Jurisdiction.exists?(prefix: prefix)
      next_letter = name[counter] || ""
      prefix = "#{prefix_base}#{next_letter.capitalize}"
      counter += 1
    end

    # Update the jurisdiction with the unique prefix
    self.prefix = prefix
  end

  def self.locality_types
    find_by_sql("SELECT DISTINCT locality_type FROM jurisdictions").pluck(
      :locality_type
    )
  end

  def self.ltsa_matcher_from_ltsa_attributes(attributes)
    municipality = attributes["MUNICIPALITY"]
    regional_district = attributes["REGIONAL_DISTRICT"]
    is_regional_district = municipality == "Rural"
    is_regional_district ? regional_district : municipality
  end

  def self.normalize_ltsa_matcher(value)
    value.to_s.downcase.gsub(/\bthe\b/, "").gsub(/[^a-z0-9]+/, " ").squish
  end

  def self.find_by_normalized_ltsa_matcher(scope, ltsa_matcher)
    # ponytail: O(n) scan of jurisdictions (~200). Upgrade to a generated
    # normalized column or Searchkick analyzer if this path is hot.
    target = normalize_ltsa_matcher(ltsa_matcher)
    return if target.blank?

    scope.find do |jurisdiction|
      [
        jurisdiction.ltsa_matcher,
        jurisdiction.reverse_qualified_name,
        jurisdiction.qualified_name
      ].any? do |candidate|
        candidate.present? && normalize_ltsa_matcher(candidate) == target
      end
    end
  end

  def self.fuzzy_find_by_ltsa_feature_attributes(attributes)
    ltsa_matcher = ltsa_matcher_from_ltsa_attributes(attributes)

    ltsa_matcher_params = {
      fields: %w[ltsa_matcher],
      misspellings: {
        edit_distance: 2
      }
    }
    is_regional_district = attributes["MUNICIPALITY"] == "Rural"
    scope = is_regional_district ? RegionalDistrict : SubDistrict

    scope.find_by(ltsa_matcher: ltsa_matcher) ||
      scope.search(ltsa_matcher, **ltsa_matcher_params).first ||
      find_by_normalized_ltsa_matcher(scope, ltsa_matcher)
  end

  def search_data
    {
      qualified_name: qualified_name.upcase,
      reverse_qualified_name: reverse_qualified_name.upcase,
      regional_district_name: regional_district_name&.upcase,
      name: name,
      type: type,
      updated_at: updated_at,
      review_managers_size: review_managers_size,
      reviewers_size: reviewers_size,
      permit_applications_size: permit_applications_size,
      user_ids: users.pluck(:id),
      inbox_enabled: inbox_enabled,
      created_at: created_at,
      manager_emails: manager_emails,
      ltsa_matcher: ltsa_matcher
    }
  end

  def should_index?
    !hide_from_search?
  end

  def self.custom_titleize_locality_type(locality_type)
    locality_type
      .split
      .map do |word|
        %w[the of].include?(word.downcase) ? word.downcase : word.capitalize
      end
      .join(" ")
  end

  def qualifier
    "#{Jurisdiction.custom_titleize_locality_type(locality_type)} of"
  end

  def qualified_name
    "#{qualifier} #{name}"
  end

  def reverse_qualified_name
    "#{name}, #{qualifier}"
  end

  def disambiguated_name
    disambiguator.present? ? "#{name} (#{disambiguator.titleize})" : name
  end

  def review_managers_size
    (review_managers&.size || 0) + (regional_review_managers&.size || 0)
  end

  def reviewers_size
    reviewers&.size || 0
  end

  def permit_applications_size
    permit_applications&.kept&.size || 0
  end

  # Mirrors the semantics of
  # Api::Concerns::Search::JurisdictionPermitApplications#jurisdiction_application_unread_status_counts
  # (the unread-filter badge on the submission inbox search page):
  #   - kept (not discarded)
  #   - status != "new_draft"
  #   - latest submission_version.viewed_at IS NULL (same field the
  #     PermitApplication searchkick index exposes as `viewed_at`)
  #   - optional sandbox scope
  def unviewed_submissions_count(sandbox: nil)
    latest_submission_version_viewed_at_sql = <<~SQL.squish
      (
        SELECT sv.viewed_at
        FROM submission_versions sv
        WHERE sv.permit_application_id = permit_applications.id
        ORDER BY sv.created_at DESC
        LIMIT 1
      )
    SQL

    permit_applications
      .kept
      .for_sandbox(sandbox)
      .where.not(status: "new_draft")
      .where("#{latest_submission_version_viewed_at_sql} IS NULL")
      .count
  end

  # Mirrors the semantics of
  # Api::Concerns::Search::JurisdictionPermitProjects#jurisdiction_unread_state_counts
  # (the unread-filter badge on the project-inbox search page):
  #   - kept (not discarded)
  #   - state != "draft"
  #   - viewed_at IS NULL
  #   - optional sandbox scope
  def unviewed_projects_count(sandbox: nil)
    permit_projects
      .kept
      .for_sandbox(sandbox)
      .where.not(state: PermitProject.states[:draft])
      .where(viewed_at: nil)
      .count
  end

  # Mirrors the jurisdiction project meeting search unread count:
  # submitted meeting requests only (status != draft), scoped to the current
  # jurisdiction and sandbox, with meeting-level viewed_at still unset.
  def unviewed_project_meetings_count(sandbox: nil)
    project_meetings
      .where(permit_projects: { discarded_at: nil, sandbox_id: sandbox&.id })
      .where.not(status: ProjectMeeting.statuses[:draft])
      .where(viewed_at: nil)
      .count
  end

  # Weekly reviewer reminder: live applications still waiting for a reviewer
  # to start work. Training Mode projects have a sandbox. in_review and later
  # are already past "new submission". Longest days_in_queue first.
  def unviewed_permit_applications
    permit_applications
      .kept
      .live
      .where(status: PermitApplication.intake_statuses)
      .sort_by { |application| -application.days_in_queue }
  end

  def submission_inbox_set_up?
    confirmed_submission_contacts.exists?
  end

  def confirmed_submission_emails
    confirmed_submission_contacts.pluck(:email).uniq
  end

  def has_confirmed_submission_contacts?
    confirmed_submission_contacts.exists?
  end

  def submission_inbox_contacts
    application_submission_contacts
  end

  def confirmed_submission_contacts
    submission_inbox_contacts.confirmed
  end

  def project_meeting_contacts
    meeting_submission_contacts
  end

  def confirmed_project_meeting_contacts
    project_meeting_contacts.confirmed
  end

  def property_information_contacts
    property_information_submission_contacts
  end

  def confirmed_property_information_contacts
    property_information_contacts.confirmed
  end

  def self.class_for_locality_type(locality_type)
    if locality_type == RegionalDistrict.locality_type
      RegionalDistrict
    else
      SubDistrict
    end
  end

  def active_external_api_keys
    external_api_keys.active
  end

  def active_step_requirements
    jurisdiction_step_requirements
  end

  # Last time Part 9 Step Code config was modified. Untouched auto-created
  # defaults do not count — applicants should see "Not available" until an admin save.
  def part_9_step_requirements_updated_at
    steps = jurisdiction_step_requirements
    return nil if steps.empty?

    meaningful =
      steps.reject { |s| s.default? && s.updated_at.to_i == s.created_at.to_i }
    meaningful.map(&:updated_at).max
  end

  def part_3_step_requirements_updated_at
    part3_occupancy_required_steps.maximum(:updated_at)
  end

  def create_integration_mappings
    return unless external_api_enabled?

    existing_mapping_template_ids =
      integration_mappings.pluck(:template_version_id)

    relevant_template_versions =
      TemplateVersion
        .published
        .or(TemplateVersion.scheduled)
        .or(TemplateVersion.deprecated.where(deprecation_reason: "new_publish"))
        .where(requirement_template_id: RequirementTemplate.kept.select(:id))
        .where.not(id: existing_mapping_template_ids)
        .order(version_date: :asc)

    relevant_template_versions.each do |template_version|
      integration_mappings.create(template_version: template_version)
    end
  end

  def blueprint
    JurisdictionBlueprint
  end

  def template_version_customization(template_version, sandbox = nil)
    jurisdiction_template_version_customizations.find_by!(
      template_version_id: template_version.id,
      sandbox: sandbox
    )
  end

  private

  def create_default_step_requirements
    jurisdiction_step_requirements.create(
      energy_step_required: ENV["PART_9_MIN_ENERGY_STEP"],
      zero_carbon_step_required: ENV["PART_9_MIN_ZERO_CARBON_STEP"],
      default: true
    )
  end

  def sanitize_html_fields
    attributes.each do |name, value|
      self[name] = sanitize(value) if name.ends_with?("_html") &&
        will_save_change_to_attribute?(name)
    end
  end

  def set_type_based_on_locality
    self.type =
      case locality_type
      when RegionalDistrict.locality_type
        "RegionalDistrict"
      else
        "SubDistrict"
      end
  end

  def set_first_nation_flag
    self.first_nation = locality_type == "first nation"
  end

  def normalize_name
    # Replace underscores with spaces
    normalized = name.gsub("_", " ")

    # Remove commas and periods
    normalized.gsub(/[,.]/, "")

    # Remove leading and trailing whitespaces
    normalized.strip!

    self.name = normalized
  end

  def normalize_locality_type
    # Convert to lowercase
    normalized = locality_type.downcase

    # Replace underscores with spaces
    normalized.gsub("_", " ")

    # Remove commas and periods
    normalized.gsub(/[,.]/, "")

    # Remove leading and trailing whitespaces
    normalized.strip!

    # Remove leading "the" or "of", case insensitive
    normalized.sub!(/\A(the|of)\s+/, "")

    # Remove trailing "the" or "of", case insensitive
    normalized.sub!(/\s+(the|of)\z/, "")

    self.locality_type = normalized
  end

  def normalize_office_telephone
    return if office_telephone.blank?

    parsed = Phonelib.parse(office_telephone)
    self.office_telephone = parsed.e164 if parsed.valid?
  end

  # Callback method to ensure a default sandbox is created
  def ensure_default_sandboxes
    if sandboxes.published.empty?
      sandboxes.build(template_version_status_scope: :published)
    end
    if sandboxes.scheduled.empty?
      sandboxes.build(template_version_status_scope: :scheduled)
    end
  end

  # Custom validation method
  def must_have_one_sandbox
    if sandboxes.empty?
      errors.add(
        :base,
        I18n.t("activerecord.errors.models.jurisdiction.no_sandboxes")
      )
    end
  end

  def inbox_enabled_requires_inbox_setup
    if inbox_enabled && !submission_inbox_set_up?
      errors.add(
        :inbox_enabled,
        I18n.t(
          "activerecord.errors.models.jurisdiction.enabled_inbox_requires_setup"
        )
      )
    end
  end

  def project_meetings_enabled_requires_setup
    return if new_record?
    return unless project_meetings_enabled
    return unless will_save_change_to_project_meetings_enabled?
    return if confirmed_project_meeting_contacts.exists?

    errors.add(
      :project_meetings_enabled,
      I18n.t(
        "activerecord.errors.models.jurisdiction.enabled_project_meetings_requires_setup"
      )
    )
  end

  def project_meetings_enabled_requires_authorization_resource
    return if new_record?
    return unless project_meetings_enabled
    return unless will_save_change_to_project_meetings_enabled?
    return if resources.project_meeting_authorization.exists?

    errors.add(
      :project_meetings_enabled,
      I18n.t(
        "activerecord.errors.models.jurisdiction.enabled_project_meetings_requires_authorization_resource"
      )
    )
  end

  def property_information_requests_enabled_requires_setup
    return if new_record?
    return unless property_information_requests_enabled
    return unless will_save_change_to_property_information_requests_enabled?
    return if confirmed_property_information_contacts.exists?

    errors.add(
      :property_information_requests_enabled,
      I18n.t(
        "activerecord.errors.models.jurisdiction.enabled_property_information_requests_requires_setup"
      )
    )
  end

  def no_duplicate_part3_occupancy_pathways
    active_steps =
      part3_occupancy_required_steps.reject(&:marked_for_destruction?)

    seen = Set.new
    active_steps.each do |step|
      key = [
        step.occupancy_key,
        step.energy_step_required,
        step.zero_carbon_step_required
      ]
      if seen.include?(key)
        errors.add(
          :base,
          I18n.t(
            "activerecord.errors.models.part3_occupancy_required_step.duplicate_pathway"
          )
        )
        break
      end
      seen.add(key)
    end
  end

  def enrolled_in_service_partner?(partner)
    service_partner_enrollments.exists?(service_partner: partner, enabled: true)
  end

  def archistar_enabled?
    enrolled_in_service_partner?(:archistar)
  end
end
