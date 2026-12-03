# frozen_string_literal: true

require "rails_helper"

RSpec.describe CollaboratorBlueprint do
  let(:jurisdiction) { create(:sub_district) }
  let(:collaborator) { create(:collaborator, jurisdiction: jurisdiction) }

  def payload_for(viewer)
    described_class.render_as_hash(collaborator, current_user: viewer)
  end

  it "includes email for jurisdiction staff of that jurisdiction" do
    staff = create(:user, :reviewer, jurisdiction: jurisdiction)
    support = create(:user, role: :technical_support)
    create(:jurisdiction_membership, user: support, jurisdiction: jurisdiction)

    [staff, support].each do |viewer|
      payload = payload_for(viewer)

      expect(payload.dig(:user, :email)).to eq(collaborator.user.email)
      expect(payload[:user]).not_to have_key(:phone_number)
    end
  end

  it "omits email for a submitter" do
    payload = payload_for(create(:user, :submitter))

    expect(payload[:user]).not_to have_key(:email)
    expect(payload.dig(:user, :first_name)).to eq(collaborator.user.first_name)
  end

  it "omits email for staff of another jurisdiction" do
    payload = payload_for(create(:user, :reviewer))

    expect(payload[:user]).not_to have_key(:email)
  end

  it "omits email when the viewer is missing" do
    payload = described_class.render_as_hash(collaborator)

    expect(payload[:user]).not_to have_key(:email)
  end
end
