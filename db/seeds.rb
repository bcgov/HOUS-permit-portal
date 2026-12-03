# This file should ensure the existence of records required to run the application in every environment (production,
# development, test). The code here should be idempotent so that it can be executed at any point in every environment.
# The data can then be loaded with the bin/rails db:seed command (or created alongside the database with db:setup).
#
# Example:
#
#   ["Action", "Comedy", "Drama", "Horror"].each do |genre_name|
#     MovieGenre.find_or_create_by!(name: genre_name)
#   end

puts "Seeding tags..."

puts "Seeding jurisdictions..."

# Creating Jurisdictions
JurisdictionSeeder.seed
jurisdictions = Jurisdiction.all

north_van =
  Jurisdiction.find_by(
    name: "North Vancouver",
    locality_type: "corporation of the city"
  )
north_van&.update!(map_position: [49.319981, -123.072414], map_zoom: 13)

north_van.update!(external_api_state: :j_on, allow_designated_reviewer: true)

van = Jurisdiction.find_by(name: "Vancouver")

# Seed Archistar enrollment for North Vancouver
JurisdictionServicePartnerEnrollment.find_or_create_by(
  jurisdiction: north_van,
  service_partner: :archistar
) { |enrollment| enrollment.enabled = true }
puts "  ✓ Created Archistar enrollment for North Vancouver"

puts "Seeding users..."
User.find_or_create_by(omniauth_username: "super_admin") do |user|
  user.role = :super_admin
  user.first_name = "SuperAdmin"
  user.last_name = "McUser"
  user.email = "super_admin@example.com"
  user.password = "P@ssword1"
  user.confirmed_at = Time.now
  user.omniauth_uid = "A41927C69D6549B8A396FCA748F53502"
  user.omniauth_provider = "idir"
  user.omniauth_email = "super_admin@example.com"
  user.omniauth_username = "super_admin"
end

User.find_or_create_by(omniauth_username: "reviewman1") do |user|
  user.role = :review_manager
  user.first_name = "ReviewManager"
  user.last_name = "McUser"
  user.email = "review_manager@example.com"
  user.password = "P@ssword1"
  user.jurisdictions = [north_van]
  user.confirmed_at = Time.now
  user.omniauth_uid = "4EC1D0E766CB4F39BA9657030D665C79"
  user.omniauth_provider = "bceidbasic"
  user.omniauth_email = "review_manager@example.com"
  user.omniauth_username = "reviewman1"
end

User.find_or_create_by(omniauth_username: "regional_review_manager") do |user|
  user.role = :regional_review_manager
  user.first_name = "RegionalReviewManager"
  user.last_name = "McUser"
  user.email = "regional_review_manager@example.com"
  user.password = "P@ssword1"
  user.jurisdictions = [north_van, van]
  user.confirmed_at = Time.now
  user.omniauth_uid = "08B5EED1DB3E42909CB050FFAA600145"
  user.omniauth_provider = "bceidbasic"
  user.omniauth_email = "regional_review_manager@example.com"
  user.omniauth_username = "regional_rm"
end

User.find_or_create_by(omniauth_username: "reviewer") do |user|
  user.role = :reviewer
  user.first_name = "Reviewer"
  user.last_name = "McUser"
  user.email = "reviewer@example.com"
  user.password = "P@ssword1"
  user.jurisdictions = [north_van]
  user.confirmed_at = Time.now
  user.omniauth_uid = "8505910FBD594495AC899BC6653F3544"
  user.omniauth_provider = "bceidbasic"
  user.omniauth_email = "reviewer@example.com"
end

User.find_or_create_by(omniauth_username: "technical_support") do |user|
  user.role = :technical_support
  user.first_name = "TechnicalSupport"
  user.last_name = "McUser"
  user.email = "technical_support@example.com"
  user.password = "P@ssword1"
  user.jurisdictions = [north_van]
  user.confirmed_at = Time.now
  user.omniauth_uid = "B7F3C2A19E8D4F6A9C1E5B0D8472A3F1"
  user.omniauth_provider = "bceidbasic"
  user.omniauth_email = "technical_support@example.com"
  user.omniauth_username = "techsupport1"
end

User.find_or_create_by(omniauth_username: "submitter") do |user|
  user.role = :submitter
  user.first_name = "Submitter"
  user.last_name = "McUser"
  user.email = "submitter@example.com"
  user.password = "P@ssword1"
  user.confirmed_at = Time.now
  user.omniauth_uid = "C2E3AA0067514FFEB587C11038E437E2"
  user.omniauth_provider = "bceidbasic"
  user.omniauth_email = "submitter@example.com"
end

4.times do |i|
  user = User.find_or_initialize_by(email: "submitter_#{i + 1}@example.com")
  user.role = :submitter
  user.first_name = "Submitter"
  user.last_name = "Number#{i + 1}"
  user.password = "P@ssword1"
  user.confirmed_at ||= Time.current
  user.skip_confirmation_notification!
  user.save!
end

# invite a usable super admin
# safeguard for development only
if Rails.env.development?
  email = "usable+super_admin@example.com"
  User.invite!(email: email) do |u|
    u.skip_confirmation_notification!
    u.role = :super_admin
    u.first_name = "Super"
    u.last_name = "Admin"
    u.save
  end
end

User.reindex

puts "Seeding contacts..."
Jurisdiction.all.each do |j|
  j
    .submission_contacts
    .where(email: "#{j.name.parameterize}@laterolabs.com")
    .first_or_create!(
      email: "#{j.name.parameterize}@laterolabs.com",
      confirmed_at: Time.now
    )
  j.update!(inbox_enabled: true, show_about_page: true)
end

if north_van
  meeting_contact =
    north_van.meeting_submission_contacts.find_or_initialize_by(
      email: "north-van-project-meetings@laterolabs.com"
    )
  meeting_contact.update!(confirmed_at: Time.now)

  property_information_contact =
    north_van.property_information_submission_contacts.find_or_initialize_by(
      email: "north-van-property-information@laterolabs.com"
    )
  property_information_contact.update!(confirmed_at: Time.now)

  unless north_van.resources.project_meeting_authorization.exists?
    north_van.resources.create!(
      category: :project_meeting_authorization,
      title: "Project meeting authorization",
      resource_type: :link,
      link_url: "https://example.com/project-meeting-authorization"
    )
  end

  north_van.reload.update!(
    project_meetings_enabled: true,
    property_information_requests_enabled: true
  )
end

if PermitApplication.first.blank?
  jurisdictions
    .first(10)
    .each do |jurisdiction|
      if jurisdiction.contacts.blank?
        rand(3..5).times do |n|
          Contact.create!(
            first_name: "Contactfirst #{n}",
            last_name: "Contactlast #{n}",
            title: "Title #{n}",
            department: "Department #{n}",
            email: "contact_#{n}_#{jurisdiction.id}@example.com",
            phone: "604-456-7802",
            contactable: jurisdiction
          )
        end
        jurisdiction.reload
        if jurisdiction.submission_contacts.blank?
          jurisdiction.submission_contacts.create!(
            email: jurisdiction.contacts.first.email,
            confirmed_at: Time.now
          )
        end
      end
    end

  User
    .submitter
    .first(10)
    .each do |user|
      if user.contacts.blank?
        rand(3..5).times do |n|
          Contact.create!(
            first_name: "Usercontactfirst #{n}",
            last_name: "Usercontactlast #{n}",
            title: "Title #{n}",
            department: "Department #{n}",
            email: "user_contact_#{n}_#{user.id}@example.com",
            address: "Address #{n}",
            phone: "604-456-7802",
            contactable: user
          )
        end
      end
    end
  Contact.reindex
  puts "Seeding requirement templates..."
  t1 =
    RequirementTemplate.find_or_create_by!(
      nickname: "New Construction - Small Scale"
    )
  t1.tag_list.add(
    "New construction",
    "Small-scale/Multi-unit housing (Part 9 BCBC)",
    "Buildings And Structures"
  )
  t1.save!

  t2 =
    RequirementTemplate.find_or_create_by!(
      nickname: "New Construction - 4+ Unit"
    )
  t2.tag_list.add(
    "New construction",
    "4+ Unit housing",
    "Buildings And Structures"
  )
  t2.save!

  t3 =
    RequirementTemplate.find_or_create_by!(nickname: "Demolition - Small Scale")
  t3.tag_list.add(
    "Demolition",
    "Small-scale/Multi-unit housing (Part 9 BCBC)",
    "Site Preparation"
  )
  t3.save!

  t4 = RequirementTemplate.find_or_create_by!(nickname: "Demolition - 4+ Unit")
  t4.tag_list.add("Demolition", "4+ Unit housing", "Site Preparation")
  t4.save!

  RequirementTemplate.reindex

  puts "Seeding requirements..."
  SeededRequirementTemplateService.seed!

  # Energy Step Code Reference Tables
  StepCode::Part9::MEUIReferencesSeeder.seed!
  StepCode::Part9::TEDIReferencesSeeder.seed!

  puts "Seeding default fuel types..."
  Part3StepCode::FuelType::DEFAULTS.each do |ft|
    Part3StepCode::FuelType.where(key: ft[:key]).first_or_create!(ft)
  end

  # Creating Permit Applications
  puts "Seeding permit applications..."
  published_template_versions = TemplateVersion.published_on_kept_templates
  submitter_user = User.find_by!(omniauth_username: "submitter")

  north_van_streets = [
    "Lonsdale Ave",
    "Chesterfield Ave",
    "St Georges Ave",
    "St Andrews Ave",
    "St Patricks Ave",
    "Ridgeway Ave",
    "Queensbury Ave",
    "Moody Ave",
    "Mahon Ave",
    "Jones Ave",
    "Hamilton Ave",
    "Grand Blvd",
    "Forbes Ave",
    "Eastern Ave",
    "Donaghy Ave",
    "Bewicke Ave",
    "Sutherland Ave",
    "Hendry Ave",
    "Fell Ave",
    "Larson Rd",
    "Westview Dr",
    "Capilano Rd",
    "Mountain Hwy",
    "Lynn Valley Rd",
    "Keith Rd",
    "Marine Dr",
    "3rd St",
    "15th St",
    "21st St",
    "23rd St"
  ]
  north_van_postal = %w[V7M V7L V7K V7J V7N V7P V7G V7H V7R]
  project_types = [
    "Grandma's attic time capsule",
    "Castle moat mood lighting",
    "Random creativity pavilion",
    "Secret handshake clubhouse",
    "Zeppelin tie-down station",
    "Haunted hedge maze annex",
    "Sourdough observatory",
    "Disco ball rumpus room",
    "Portal closet",
    "Volcano lair HVAC upgrade",
    "Dolphin whistle testing lab",
    "Moon garden terrarium palace",
    "Rubber duck command center"
  ]

  # PIDs below are made up. Skip the ParcelMap lookup PermitProject runs when pid changes.
  PermitProject.skip_callback(:save, :before, :fetch_coordinates)

  60.times do |index|
    current_jurisdiction =
      index < 45 ? north_van : jurisdictions.first(10).sample
    street = north_van_streets.sample
    street_num = rand(100..9999)
    postal =
      "#{north_van_postal.sample} #{rand(1..9)}#{("A".."Z").to_a.sample}#{rand(1..9)}"
    project_type = project_types.sample

    permit_project =
      PermitProject.create!(
        owner: submitter_user,
        jurisdiction: current_jurisdiction,
        title: "#{project_type} — #{street_num}",
        full_address: "#{street_num} #{street}, North Vancouver, BC, #{postal}",
        pid: format("%09d", rand(1..999_999_999)),
        pin: format("PIN%06d", index + 1)
      )

    num_apps = rand(1..4)
    num_apps.times do |app_idx|
      template_version = published_template_versions.sample
      nickname =
        (
          if app_idx == 0
            "Main permit — #{street_num} #{street}"
          else
            "#{project_type} permit ##{app_idx + 1}"
          end
        )
      PermitApplication.create!(
        nickname: nickname,
        permit_project: permit_project,
        submitter: submitter_user,
        template_version: template_version
      )
    end

    # Also create 1-2 draft applications per project
    rand(1..2).times do
      draft_tv = published_template_versions.sample
      PermitApplication.create!(
        permit_project: permit_project,
        submitter: submitter_user,
        template_version: draft_tv,
        status: :new_draft
      )
    end
  end
end
PermitApplication.reindex

puts "Seeding template categories..."
TemplateCategorySeeder.seed!

puts "Seeding jurisdiction customizations..."
TemplateVersion
  .limit(3)
  .each do |tv|
    JurisdictionTemplateVersionCustomization.find_or_create_by!(
      jurisdiction: north_van,
      template_version: tv
    ) do |customization|
      # any other data to add
    end
  end

puts "Seeding EULA..."
EulaUpdater.run

puts "Seeding default revision reasons..."
RevisionReasonSeeder.seed

if Rails.env.development?
  puts "Ensuring site configuration inbox is enabled for development..."
  site_config = SiteConfiguration.instance
  site_config.update(
    inbox_enabled: true,
    code_compliance_enabled: true,
    qa_tools_enabled: true,
    project_meetings_enabled: true,
    allow_designated_reviewer: true
  )
end

puts "Seeding help videos..."

help_video_section_count = HelpVideoSeeder.call
puts "  ✓ Seeded #{help_video_section_count} help video sections"

puts "Seeding Permit Projects from Permit Applications..."
PermitProjectSeederService.call

# ── Showcase project states & permit application statuses ──
puts "Distributing projects across kanban states and setting permit application statuses..."

reviewer_user = User.find_by(omniauth_username: "reviewer")
reason_codes = RevisionReason.pluck(:reason_code)

# Build submission versions & revision requests for a PA, then set its status.
# Rules:
#   new_draft           → 0 submission versions
#   newly_submitted     → 1 submission version
#   revisions_requested → 1+ submission versions, latest has revision request(s)
#   resubmitted         → 2+ submission versions
#   in_review / approved / issued / withdrawn → 1 submission version (progressed from submitted)
seed_pa_status =
  lambda do |pa, target_status|
    target = target_status.to_sym

    if target == :new_draft
      pa.update_column(:status, PermitApplication.statuses[:new_draft])
      return
    end

    # Simulate first submit 1–30 days ago (not pa.created_at + hours: that pushes brand-new PAs into the future).
    first_submit_hours_ago = rand(24..720)
    base_time = Time.current - first_submit_hours_ago.hours
    base_time = [base_time, pa.created_at + 1.minute].max
    base_time = [base_time, Time.current].min

    # Every non-draft PA needs at least one submission version
    sv1 =
      pa.submission_versions.create!(
        form_json: pa.template_version&.form_json || {},
        submission_data: {
        },
        created_at: base_time,
        updated_at: base_time
      )

    requirement_json = { "id" => "requirement", "key" => "field" }

    case target
    when :revisions_requested
      sv1.revision_requests.create!(
        reason_code: reason_codes.sample || "other",
        requirement_json: requirement_json,
        comment: "Please address the highlighted items.",
        user: reviewer_user
      )
      pa.update_columns(
        status: PermitApplication.statuses[:revisions_requested],
        revisions_requested_at: [base_time + 1.day, Time.current].min
      )
    when :resubmitted
      # A resubmission is a later version. Pull the first submit back when it
      # was clamped to now, so the second version is still strictly after it.
      first_time = [base_time, Time.current - 3.days].min
      first_time = [first_time, pa.created_at + 1.minute].max
      sv1.update_columns(created_at: first_time, updated_at: first_time)

      resub_time = [first_time + rand(24..48).hours, Time.current].min
      resub_time = first_time + 1.minute if resub_time <= first_time

      pa.submission_versions.create!(
        form_json: pa.template_version&.form_json || {},
        submission_data: {
        },
        created_at: resub_time,
        updated_at: resub_time
      )
      pa.update_columns(status: PermitApplication.statuses[:resubmitted])
    else
      pa.update_column(:status, PermitApplication.statuses[target])
    end
  end

# Dedicated North Vancouver project for reviewer submission-inbox / project-detail QA.
# Idempotent: tops up reviewer-visible applications (not +new_draft+) on every seed.
puts "Ensuring Inbox test project (North Vancouver) with reviewer-visible permit applications..."
inbox_test_project_title = "Inbox test project"
inbox_test_visible_app_target = 28
inbox_test_visible_statuses = %i[
  newly_submitted
  in_review
  revisions_requested
  resubmitted
  approved
  issued
  withdrawn
].freeze

if north_van.present?
  submitter_for_inbox_test = User.find_by(omniauth_username: "submitter")
  published_for_inbox_test = TemplateVersion.published_on_kept_templates

  if submitter_for_inbox_test.present? && reviewer_user.present? &&
       published_for_inbox_test.exists?
    inbox_test_project =
      PermitProject.find_or_initialize_by(
        jurisdiction: north_van,
        owner: submitter_for_inbox_test,
        title: inbox_test_project_title
      )
    if inbox_test_project.new_record?
      inbox_test_project.assign_attributes(
        full_address: "123 Lonsdale Ave, North Vancouver, BC, V7M 2G4",
        pid: "900INBOX1",
        pin: "INBOXTEST"
      )
      inbox_test_project.save!
    end

    idx = 0
    while inbox_test_project.reload.permit_applications.kept.count(
            &:submitted_at_least_once?
          ) < inbox_test_visible_app_target
      break if idx >= 100 # safety: avoid infinite loop if statuses fail to seed

      tv = published_for_inbox_test.sample
      pa =
        PermitApplication.create!(
          nickname: "Inbox test — permit #{idx + 1}",
          permit_project: inbox_test_project,
          submitter: submitter_for_inbox_test,
          template_version: tv
        )
      seed_pa_status.call(
        pa,
        inbox_test_visible_statuses[idx % inbox_test_visible_statuses.size]
      )
      idx += 1
    end

    puts "  ✓ #{inbox_test_project_title}: #{inbox_test_project.permit_applications.kept.count(&:submitted_at_least_once?)} reviewer-visible permit applications"
  else
    puts "  (skipped Inbox test project: need submitter, reviewer, and published template versions)"
  end
end

north_van_projects = PermitProject.where(jurisdiction: north_van).to_a.shuffle

if north_van_projects.size >= 10
  state_distribution = [
    [:queued, [[:newly_submitted], [:new_draft]]],
    [:queued, [[:resubmitted], [:newly_submitted]]],
    [:queued, [[:revisions_requested]]],
    [:queued, [[:newly_submitted]]],
    [:queued, [[:newly_submitted], [:resubmitted]]],
    [:in_progress, [[:in_review], [:in_review], [:newly_submitted]]],
    [:in_progress, [[:revisions_requested], [:in_review], [:approved]]],
    [:in_progress, [[:in_review]]],
    [:in_progress, [[:in_review], [:newly_submitted]]],
    [:ready, [[:approved], [:approved]]],
    [:ready, [[:approved]]],
    [:ready, [[:approved], [:in_review]]],
    [:permit_issued, [[:issued], [:issued]]],
    [:permit_issued, [[:approved], [:issued]]],
    [:permit_issued, [[:issued]]],
    [:active, [[:issued], [:issued], [:issued]]],
    [:active, [[:issued], [:issued]]],
    [:active, [[:issued]]],
    [:complete, [[:issued]]],
    [:complete, [[:issued], [:issued]]],
    [:waiting, [[:in_review], [:newly_submitted]]],
    [:waiting, [[:revisions_requested]]],
    [:waiting, [[:in_review], [:resubmitted]]],
    [:closed, [[:withdrawn]]],
    [:closed, [[:withdrawn], [:issued]]]
  ]

  state_distribution.each_with_index do |(target_state, pa_statuses), idx|
    project = north_van_projects[idx]
    next unless project

    project.update_column(:state, PermitProject.states[target_state])

    kept_apps = project.permit_applications.kept.to_a
    pa_statuses.each_with_index do |pa_status, pa_idx|
      pa = kept_apps[pa_idx]
      next unless pa

      seed_pa_status.call(pa, pa_status.first)
    end
  end

  # Spread enqueued_at across non-draft projects (permit applications use submitted_at from versions)
  non_draft = north_van_projects.select { |p| p.reload.state != "draft" }
  non_draft.each_with_index do |project, idx|
    enqueued = (idx * 2 + 1).days.ago
    project.update_column(:enqueued_at, enqueued)
  end

  puts "  ✓ Distributed #{[state_distribution.size, north_van_projects.size].min} projects across kanban states"

  # Seed queue clock values for realistic "days in queue" display
  puts "Seeding queue clock values..."
  pa_our_court = PermitApplication.our_court_statuses
  pp_our_court = PermitProject.our_court_states

  non_draft.each_with_index do |project, idx|
    enqueued = project.enqueued_at || (idx * 2 + 1).days.ago
    banked_days = rand(0..idx)

    if pp_our_court.include?(project.state)
      clock_start = enqueued + banked_days.days
      clock_start = [clock_start, Time.current].min
      project.update_columns(
        queue_time_seconds: banked_days * 86_400,
        queue_clock_started_at: clock_start
      )
    else
      total_days = [(Time.current - enqueued).to_i / 86_400, 1].max
      project.update_columns(
        queue_time_seconds: [total_days - rand(0..3), 0].max * 86_400,
        queue_clock_started_at: nil
      )
    end
  end

  PermitApplication
    .joins(:permit_project)
    .where(permit_projects: { jurisdiction_id: north_van.id })
    .where.not(status: :new_draft)
    .find_each do |pa|
      submitted_at = pa.submitted_at
      next unless submitted_at

      age_seconds = [(Time.current - submitted_at).to_i, 0].max

      if pa_our_court.include?(pa.status)
        banked = rand(0..(age_seconds / 4))
        clock_start = submitted_at + banked.seconds
        clock_start = [clock_start, Time.current].min
        pa.update_columns(
          queue_time_seconds: banked,
          queue_clock_started_at: clock_start
        )
      else
        banked = rand((age_seconds / 4)..(age_seconds * 3 / 4))
        pa.update_columns(
          queue_time_seconds: banked,
          queue_clock_started_at: nil
        )
      end
    end

  puts "  ✓ Seeded queue clock values"

  puts "Assigning project review collaborators..."
  reviewer_collab = north_van.collaborators.find_by(user: reviewer_user)
  rm_collab =
    north_van.collaborators.find_by(
      user: User.find_by(omniauth_username: "reviewman1")
    )

  collab_projects =
    north_van_projects
      .select do |p|
        p.reload.state.in?(%w[in_progress ready permit_issued active])
      end
      .first(8)

  collab_projects.each_with_index do |project, idx|
    collab = idx.even? ? reviewer_collab : rm_collab
    next unless collab

    project.assign_project_review_collaborator!(collab.id)
  rescue => e
    Rails.logger.warn(
      "Seed: failed to assign review collaborator for project #{project.id}: #{e.message}"
    )
  end

  puts "  ✓ Assigned review collaborators to #{collab_projects.size} projects"

  puts "Seeding project meeting requests..."
  submitter = User.find_by(omniauth_username: "submitter")
  meeting_seed_projects =
    if submitter
      north_van_projects
        .select { |project| project.owner_id == submitter.id }
        .reject { |project| project.title == inbox_test_project_title }
        .first(18)
    else
      []
    end

  meeting_statuses = %i[open scheduled completed withdrawn].freeze
  seeded_meeting_count = 0

  meeting_seed_projects.each_with_index do |project, idx|
    next if project.project_meetings.exists?

    status = meeting_statuses[idx % meeting_statuses.size]
    submitted_at = (idx + 2).days.ago
    requested_by = submitter
    confirmed_date =
      case status
      when :scheduled
        (idx + 1).days.from_now.change(hour: 10 + (idx % 5), min: 0)
      when :completed
        (idx + 1).days.ago.change(hour: 10 + (idx % 5), min: 0)
      else
        nil
      end

    meeting =
      project.project_meetings.build(
        requested_by: requested_by,
        status: status,
        requester_relationship: :owner_or_landholder,
        contact_name: requested_by.name,
        contact_email: requested_by.email,
        contact_phone_number:
          requested_by.phone_number.presence || "250555#{format("%04d", idx)}",
        project_description:
          [
            "Discuss zoning constraints before submitting revised drawings.",
            "Review proposed coach house siting and access requirements.",
            "Confirm documentation needed for the next permit submission.",
            "Walk through servicing questions for the proposed renovation."
          ][
            idx % 4
          ],
        meeting_notes:
          [
            "Applicant asked for clarification on setbacks.",
            "Bring latest site plan and project context.",
            "Review staff should confirm next steps after the meeting.",
            "Potential follow-up with engineering may be required."
          ][
            idx % 4
          ],
        request_property_information: idx.even?,
        submitted_at: submitted_at,
        viewed_at: idx % 3 == 0 ? submitted_at + 2.hours : nil,
        confirmed_date: confirmed_date,
        contact_method:
          (status.in?(%i[scheduled completed]) ? :videoconference : nil),
        scheduled_at:
          status.in?(%i[scheduled completed]) ? submitted_at + 1.day : nil,
        completed_at: status == :completed ? submitted_at + 3.days : nil,
        withdrawn_at: status == :withdrawn ? submitted_at + 2.days : nil,
        meeting_url:
          (
            if status.in?(%i[scheduled completed])
              "https://meet.example.com/project-meeting-#{idx + 1}"
            else
              nil
            end
          )
      )

    meeting.save!
    seeded_meeting_count += 1
  rescue => e
    Rails.logger.warn(
      "Seed: failed to create project meeting for project #{project.id}: #{e.message}"
    )
  end

  puts "  ✓ Seeded #{seeded_meeting_count} project meeting requests for submitter (#{submitter&.omniauth_username || "n/a"})"
end

puts "Seeding project memberships..."

submitter_owner = User.find_by(email: "submitter@example.com")
member_users =
  (1..4).map { |i| User.find_by!(email: "submitter_#{i}@example.com") }

if submitter_owner.blank? || north_van.blank?
  puts "  (skipped project memberships: need submitter@example.com and North Vancouver)"
else
  owner_projects =
    PermitProject.where(owner: submitter_owner).order(:created_at, :id).to_a
  if owner_projects.empty?
    owner_projects = [
      PermitProject.create!(
        owner: submitter_owner,
        jurisdiction: north_van,
        title: "Submitter house",
        full_address: "200 West 1st Street, North Vancouver, BC"
      )
    ]
  end

  half_projects = owner_projects.last((owner_projects.size / 2.0).ceil)
  half_members = member_users.first((member_users.size / 2.0).ceil)
  ProjectMembership.where(
    permit_project: owner_projects - half_projects,
    user: half_members
  ).destroy_all
  member_profiles = [
    [:full, :none, ["Architect"]],
    [:expanded, :alternate, ["Coordinating registered professional"]],
    [:limited, :none, ["Builder"]],
    [:limited, :none, []]
  ]

  half_projects.each do |project|
    half_members.each_with_index do |user, index|
      access, designation, roles = member_profiles[index]
      membership =
        ProjectMembership.find_or_initialize_by(
          user: user,
          permit_project: project
        )
      membership.access = access
      membership.contact_designation = designation
      membership.role_list = roles
      if designation != :none && !membership.project_contact_provided?
        membership.use_profile_contact = true
      end
      membership.save!
    end
  end

  submitter_1 = member_users[0]
  owned_project =
    PermitProject.find_or_initialize_by(
      owner: submitter_1,
      title: "Submitter 1 house"
    )
  if owned_project.new_record?
    owned_project.jurisdiction = north_van
    owned_project.full_address = "100 West 1st Street, North Vancouver, BC"
    owned_project.save!
  end

  # A kept application keeps reporting samples from also handing this account
  # a second owned project.
  template_version = TemplateVersion.published_on_kept_templates.first
  if template_version && owned_project.permit_applications.none?
    PermitApplication.create!(
      nickname: "Submitter 1 house",
      permit_project: owned_project,
      submitter: submitter_1,
      template_version: template_version
    )
  end
end

# Charts omit themselves below Reports::Base::SMALL_N. After db:reset the rest of
# this file leaves one submitter, one submitting jurisdiction, and no Part 9
# step codes — which is why Super Admin reporting shows "Too few records (1)".
puts "Seeding reporting chart sample data..."
reporting_chart_min = Reports::Base::SMALL_N
reporting_templates = TemplateVersion.published_on_kept_templates
reporting_submitter = User.find_by(omniauth_username: "submitter")

if reporting_templates.none? || reporting_submitter.blank? || north_van.blank?
  puts "  (skipped reporting samples: need published templates, submitter, and North Vancouver)"
else
  seed_reporting_application =
    lambda do |owner, jurisdiction|
      project =
        PermitProject.create!(
          owner: owner,
          jurisdiction: jurisdiction,
          title: "Reporting sample — #{jurisdiction.name}",
          full_address: "100 Seed St, #{jurisdiction.name}, BC, V0A 1A1",
          pid: format("%09d", rand(1..999_999_999)),
          pin: "RPT#{SecureRandom.hex(4)}"
        )
      application =
        PermitApplication.create!(
          nickname: "Reporting sample",
          permit_project: project,
          submitter: owner,
          template_version: reporting_templates.sample
        )
      seed_pa_status.call(application, :newly_submitted)
      application
    end

  submitter_ids_with_apps =
    PermitApplication
      .kept
      .live
      .joins(:submitter_membership)
      .distinct
      .pluck("project_memberships.user_id")
  jurisdiction_ids_with_submissions =
    SubmissionVersion
      .joins(permit_application: :permit_project)
      .merge(PermitApplication.kept)
      .merge(PermitProject.live)
      .distinct
      .pluck("permit_projects.jurisdiction_id")

  needed_submitters = [
    reporting_chart_min - submitter_ids_with_apps.length,
    0
  ].max
  needed_jurisdictions = [
    reporting_chart_min - jurisdiction_ids_with_submissions.length,
    0
  ].max
  extra_pairs = [needed_submitters, needed_jurisdictions].max

  unused_submitters =
    if submitter_ids_with_apps.empty?
      User.kept.submitter.to_a
    else
      User.kept.submitter.where.not(id: submitter_ids_with_apps).to_a
    end
  unused_jurisdictions =
    if jurisdiction_ids_with_submissions.empty?
      Jurisdiction.order(:name).to_a
    else
      Jurisdiction
        .where.not(id: jurisdiction_ids_with_submissions)
        .order(:name)
        .to_a
    end

  extra_pairs.times do |index|
    owner =
      unused_submitters[index] ||
        User.find_or_create_by!(
          email: "reporting_submitter_#{index + 1}@example.com"
        ) do |user|
          user.role = :submitter
          user.first_name = "Reporting"
          user.last_name = "Submitter#{index + 1}"
          user.password = "P@ssword1"
          user.confirmed_at = Time.current
        end
    jurisdiction = unused_jurisdictions[index] || north_van
    seed_reporting_application.call(owner, jurisdiction)
  end

  existing_part_9 =
    Part9StepCode
      .kept
      .joins(permit_application: :permit_project)
      .merge(PermitApplication.kept)
      .where(permit_projects: { sandbox_id: nil })
      .where(
        "EXISTS (SELECT 1 FROM submission_versions sv WHERE sv.permit_application_id = permit_applications.id)"
      )
      .count
  needed_part_9 = [reporting_chart_min - existing_part_9, 0].max

  needed_part_9.times do
    host =
      PermitApplication
        .kept
        .live
        .joins(:submission_versions)
        .where
        .missing(:step_code)
        .first
    host ||= seed_reporting_application.call(reporting_submitter, north_van)

    # ponytail: reporting only needs a live submitted Part 9 row. Plan-document
    # validation requires a supporting doc the rest of seeds never attach.
    step_code =
      Part9StepCode.new(creator: host.submitter, permit_application: host)
    step_code.save!(validate: false)
  end

  puts "  ✓ Reporting samples at or above #{reporting_chart_min} records for charted reports"
end

Reports::Registry.keys.each do |key|
  %w[3_months 6_months 12_months all_time].each do |preset|
    Rails.cache.delete("reports/#{key}/#{preset}")
  end
end

User.reindex
PermitApplication.reindex
PermitProject.reindex
StepCode.reindex
ProjectMeeting.reindex

puts "Running pending data migrations..."
DataMigrate::DatabaseTasks.migrate
