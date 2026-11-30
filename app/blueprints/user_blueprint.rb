class UserBlueprint < Blueprinter::Base
  identifier :id

  # Another person embedded on a record. Email and phone stay on :base,
  # which is the user's own account and admin user management.
  view :minimal do
    fields :role,
           :first_name,
           :last_name,
           :organization,
           :certified,
           :confirmed_at,
           :discarded_at
  end

  # Review collaborator contact. Email is present only when the viewer is
  # jurisdiction staff of this collaborator's jurisdiction.
  view :collaborator do
    include_view :minimal
    field :email,
          if: ->(_field_name, _user, options) do
            UserBlueprint.expose_collaborator_contact?(options)
          end
  end

  view :accepted_license_agreements do
    association :license_agreements, blueprint: UserLicenseAgreementBlueprint
  end

  view :base do
    include_view :minimal
    fields :email,
           :phone_number,
           :unconfirmed_email,
           :omniauth_username,
           :omniauth_email,
           :omniauth_provider,
           :created_at,
           :confirmation_sent_at,
           :discarded_at,
           :last_sign_in_at,
           :department
    association :preference, blueprint: PreferenceBlueprint
  end

  view :external_api do
    fields :email, :first_name, :last_name
  end

  view :current_user do
    include_view :base
    field :eula_accepted do |user, _options|
      user.eula_variant.present? &&
        user.license_agreements.active_agreement(user.eula_variant).present?
    end
  end

  view :extended do
    include_view :base
    include_view :current_user
    association :jurisdictions,
                blueprint: JurisdictionBlueprint,
                view: :extended,
                options: ->(_user, options) { options }
  end

  view :jurisdiction_users do
    include_view :base

    field :jurisdiction_membership_created_at do |user, options|
      jurisdiction_id = options[:jurisdiction_id]
      next unless jurisdiction_id

      user
        .jurisdiction_memberships
        .find { |membership| membership.jurisdiction_id == jurisdiction_id }
        &.created_at
    end
  end

  view :invited_user do
    fields :email, :role

    association :jurisdictions, blueprint: JurisdictionBlueprint, view: :minimal

    field :invitation_promotes_existing_submitter do |user, _options|
      user.invitation_promotes_existing_submitter?
    end

    field :invited_by_email do |user, _options|
      user.invited_by&.email
    end

    association :invited_to_jurisdiction,
                blueprint: JurisdictionBlueprint,
                view: :minimal do |user, _options|
      user
        .jurisdiction_memberships
        &.order(updated_at: :desc)
        &.first
        &.jurisdiction
    end
  end

  def self.expose_collaborator_contact?(options)
    viewer = options[:current_user]
    jurisdiction_id = options[:collaborator_jurisdiction_id]
    viewer&.jurisdiction_staff? && jurisdiction_id.present? &&
      viewer.member_of?(jurisdiction_id)
  end
end
