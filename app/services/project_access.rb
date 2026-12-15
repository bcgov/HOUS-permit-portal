# The project access matrix. One method per group of rows that must change
# together. A caller with no accepted
# membership gets false everywhere. Review staff are not an access level;
# policies OR their jurisdiction check with these answers. Rules that need
# a record (last Full member, pending invite) stay on the
# policy.
class ProjectAccess
  # Access levels that pass a check, for policy scopes. Derived from the
  # instance method so a scope cannot drift from the check.
  def self.levels(check)
    ProjectMembership.accesses.filter_map do |level, value|
      value if new_for_level(level).public_send(check)
    end
  end

  # EXISTS clause for a policy scope. Binds :uid.
  def self.member_sql(check, project_id_sql = "permit_projects.id")
    levels = levels(check)
    return "FALSE" if levels.empty?

    <<~SQL.squish
      EXISTS (
        SELECT 1 FROM project_memberships pm
        WHERE pm.permit_project_id = #{project_id_sql}
          AND pm.user_id = :uid
          AND pm.access IN (#{levels.join(", ")})
      )
    SQL
  end

  def self.new_for_level(level)
    new(nil, nil, nil, membership: ProjectMembership.new(access: level))
  end
  private_class_method :new_for_level

  attr_reader :membership

  def initialize(user, sandbox, project, membership: nil)
    @user = user
    @sandbox = sandbox
    @project = project
    @membership = membership || load_membership
  end

  def level
    membership&.access
  end

  # Project name, information, status, people, and the application list
  # (name and status only).
  def view_project?
    member?
  end

  def edit_project?
    full?
  end

  # Not in the public grid.
  def pin_project?
    member?
  end

  # No route or UI yet.
  def archive_project?
    full?
  end

  # Full, or Expanded with allow_invite. Limited stays denied.
  # Offering Full is invite_at_full?.
  def invite_people?
    full? || (expanded? && membership.allow_invite)
  end

  # Offer Full, and re-send or cancel a Full invite. Full only.
  def invite_at_full?
    full?
  end

  # Change access or contact designation, and remove an active member.
  # Hard Full block, not a grant. The grants pass must leave this Full-only.
  def manage_member_standing?
    full?
  end

  # Anyone on this project. Limited stays denied, including their own.
  # This is not a future grant.
  def edit_role_tags?(_target)
    full_or_expanded?
  end

  # Pending and expired invitations. Limited stays denied. This is not a future grant.
  def view_invitations?
    full_or_expanded?
  end

  def add_application?
    full_or_expanded?
  end

  # Project-wide. A block grant opens one application through
  # PermitApplicationPolicy, not every application on the project.
  def view_application?
    full_or_expanded?
  end

  # Project-wide edit. A Limited block grant is checked on that application.
  def edit_application?
    full_or_expanded?
  end

  # Limited stays denied unless this application has an application grant.
  def submit_application?
    full_or_expanded?
  end

  # Assign a block grant.
  def assign_block?
    full_or_expanded?
  end

  # Assign the grant that opens one whole application. Full and Expanded.
  def assign_application?
    full_or_expanded?
  end

  # Full archives any draft. Any member archives a draft they created.
  def archive_draft?(application)
    return true if full?
    return false unless member? && @user

    application.created_by_type == "User" &&
      application.created_by_id == @user.id
  end

  # Limited stays denied. This is not a future grant.
  def delete_step_code?
    full_or_expanded?
  end

  # List, detail, documents, request, edit, calendar, withdraw, and notes
  # from the local government.
  # Limited stays denied. This is not a future grant.
  def manage_meetings?
    full_or_expanded?
  end

  # The notes tab and the project notes CSV.
  # Limited stays denied. This is not a future grant.
  def view_project_notes?
    full_or_expanded?
  end

  # The activity tab.
  # Limited stays denied. This is not a future grant.
  def view_activity?
    full_or_expanded?
  end

  # An application grant only changes the three whole-application permissions
  # on that application's detail response. Assigning access stays project-wide.
  def to_h(application: nil)
    granted =
      limited? && application.present? &&
        application.permit_project_id == @project.id &&
        application.application_granted_to?(@user)

    {
      level: level,
      edit_project: edit_project?,
      invite_people: invite_people?,
      manage_member_standing: manage_member_standing?,
      view_invitations: view_invitations?,
      add_application: add_application?,
      view_application: view_application? || granted,
      edit_application: edit_application? || granted,
      submit_application: submit_application? || granted,
      manage_application_access: assign_application?,
      delete_step_code: delete_step_code?,
      manage_meetings: manage_meetings?,
      view_project_notes: view_project_notes?,
      view_activity: view_activity?
    }
  end

  private

  def load_membership
    return unless @user && @project&.persisted?
    return unless @user.super_admin? || @project.sandbox_id == @sandbox&.id

    @project.project_memberships.find_by(user_id: @user.id)
  end

  def member?
    membership.present?
  end

  def full?
    membership&.full? || false
  end

  def expanded?
    membership&.expanded? || false
  end

  def limited?
    membership&.limited? || false
  end

  def full_or_expanded?
    full? || expanded?
  end
end
