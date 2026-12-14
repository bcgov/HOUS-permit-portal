class ProjectMembershipBlueprint < Blueprinter::Base
  identifier :id

  fields :user_id,
         :permit_project_id,
         :access,
         :contact_designation,
         :allow_invite,
         :status

  field :use_profile_contact do |membership|
    membership.using_profile_contact?
  end

  field :project_contact_email do |membership|
    membership.resolved_project_contact_email
  end

  field :project_contact_phone do |membership|
    membership.resolved_project_contact_phone
  end

  field :name do |membership|
    membership.display_name
  end

  field :first_name do |membership|
    membership.user&.first_name || membership.invited_first_name
  end

  field :organization do |membership|
    membership.user&.organization
  end

  field :role_tags do |membership|
    membership.role_list.to_a
  end

  field :can_edit_role_tags do |membership, options|
    options[:project_access]&.edit_role_tags?(membership) || false
  end
end
