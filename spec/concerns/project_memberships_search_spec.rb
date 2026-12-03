require "rails_helper"

RSpec.describe Api::Concerns::Search::ProjectMemberships,
               type: :controller,
               search: true do
  controller(Api::ApplicationController) do
    include Api::Concerns::Search::ProjectMemberships
  end

  let(:owner) do
    create(:user, :submitter, first_name: "Olivia", last_name: "Owner")
  end
  let(:architect) do
    create(:user, :submitter, first_name: "Mina", last_name: "Member")
  end
  let(:builder) do
    create(:user, :submitter, first_name: "Bo", last_name: "Builder")
  end
  let(:project) { create(:permit_project, owner: owner) }
  let(:other_project) { create(:permit_project, owner: owner) }
  let(:creator_membership) do
    project.project_memberships.find_by!(user_id: owner.id)
  end
  let!(:architect_membership) do
    membership =
      create(
        :project_membership,
        user: architect,
        permit_project: project,
        access: :full
      )
    membership.role_list = ["Architect"]
    membership.save!
    membership
  end
  let!(:builder_membership) do
    membership =
      create(
        :project_membership,
        user: builder,
        permit_project: project,
        access: :limited
      )
    membership.role_list = ["Builder"]
    membership.save!
    membership
  end
  let!(:other_membership) do
    create(
      :project_membership,
      permit_project: other_project,
      user: create(:user, :submitter, first_name: "Other", last_name: "Project")
    )
  end

  before do
    allow(controller).to receive(:project_membership_search_params).and_return(
      search_params
    )
    controller.instance_variable_set(:@permit_project, project)
    User.reindex
    ProjectMembership.reindex
  end

  describe "perform_project_membership_search" do
    context "when the query is blank" do
      let(:search_params) { { query: "", page: 1, per_page: 10 } }

      it "names the primary contact and every alternate" do
        architect_membership.update!(
          contact_designation: :alternate,
          project_contact_email: "architect@example.com"
        )
        builder_membership.update!(
          contact_designation: :alternate,
          project_contact_phone: "2505551212"
        )
        controller.perform_project_membership_search

        meta = controller.project_people_meta
        expect(meta[:primary_contact_name]).to eq("Olivia Owner")
        expect(meta[:alternate_contact_names]).to contain_exactly(
          "Mina Member",
          "Bo Builder"
        )
      end

      it "returns this project's memberships, including the creator" do
        controller.perform_project_membership_search

        expect(
          controller.instance_variable_get(:@project_membership_search).results
        ).to contain_exactly(
          creator_membership,
          architect_membership,
          builder_membership
        )
        expect(
          controller.instance_variable_get(:@project_membership_search).results
        ).not_to include(other_membership)
      end
    end

    context "when the query matches a member name" do
      let(:search_params) { { query: "Mina", page: 1, per_page: 10 } }

      it "returns that member" do
        controller.perform_project_membership_search

        expect(
          controller.instance_variable_get(:@project_membership_search).results
        ).to contain_exactly(architect_membership)
      end
    end

    context "when the query matches the owner name" do
      let(:search_params) { { query: "Olivia", page: 1, per_page: 10 } }

      it "returns the creator membership" do
        controller.perform_project_membership_search

        expect(
          controller.instance_variable_get(:@project_membership_search).results
        ).to contain_exactly(creator_membership)
      end
    end

    context "when filtering by access" do
      let(:search_params) do
        { query: "", page: 1, per_page: 10, filters: { access: ["full"] } }
      end

      it "returns members with that access" do
        controller.perform_project_membership_search

        expect(
          controller.instance_variable_get(:@project_membership_search).results
        ).to contain_exactly(creator_membership, architect_membership)
      end
    end

    context "when filtering by role" do
      let(:search_params) do
        {
          query: "",
          page: 1,
          per_page: 10,
          filters: {
            role_tags: ["Builder"]
          }
        }
      end

      it "returns members tagged with that role" do
        controller.perform_project_membership_search

        expect(
          controller.instance_variable_get(:@project_membership_search).results
        ).to contain_exactly(builder_membership)
      end
    end

    context "when sorting by name" do
      let(:search_params) do
        {
          query: "",
          page: 1,
          per_page: 10,
          sort: {
            field: "name",
            direction: "asc"
          }
        }
      end

      it "returns memberships in name order" do
        controller.perform_project_membership_search

        expect(result_names).to eq(
          ["Bo Builder", "Mina Member", "Olivia Owner"]
        )
      end
    end

    context "when sorting by role" do
      let(:search_params) do
        {
          query: "",
          page: 1,
          per_page: 10,
          sort: {
            field: "role",
            direction: "asc"
          }
        }
      end

      it "returns memberships in role label order" do
        controller.perform_project_membership_search

        expect(result_roles).to eq(["", "Architect", "Builder"])
      end
    end

    context "when sorting by access" do
      let(:search_params) do
        {
          query: "",
          page: 1,
          per_page: 10,
          sort: {
            field: "access",
            direction: "asc"
          }
        }
      end

      it "orders limited, then expanded, then full" do
        architect_membership.update!(access: :expanded)
        ProjectMembership.reindex
        controller.perform_project_membership_search

        expect(result_accesses).to eq(%w[limited expanded full])
      end
    end

    context "when sorting by status" do
      let(:search_params) do
        {
          query: "",
          page: 1,
          per_page: 10,
          sort: {
            field: "status",
            direction: "asc"
          }
        }
      end
      let!(:pending_membership) do
        create(
          :project_membership,
          :pending_invitation,
          permit_project: project,
          invited_by: owner,
          invited_first_name: "Pending",
          invited_last_name: "Person",
          invitation_sent_at: 1.hour.ago
        )
      end
      let!(:expired_membership) do
        create(
          :project_membership,
          :pending_invitation,
          permit_project: project,
          invited_by: owner,
          invited_first_name: "Expired",
          invited_last_name: "Person",
          invitation_sent_at: 5.days.ago
        )
      end

      before do
        access = instance_double(ProjectAccess, view_invitations?: true)
        allow(controller).to receive(:project_access).and_return(access)
        ProjectMembership.reindex
      end

      it "orders active, then expired, then pending" do
        expect(pending_membership.pending?).to be true
        expect(expired_membership.expired?).to be true
        controller.perform_project_membership_search

        expect(result_statuses).to eq(%w[active active active expired pending])
      end
    end

    context "when the sort field is not a column" do
      let(:search_params) do
        {
          query: "",
          page: 1,
          per_page: 10,
          sort: {
            field: "invitation_token",
            direction: "asc"
          }
        }
      end

      it "keeps the default membership set" do
        controller.perform_project_membership_search

        expect(
          controller.instance_variable_get(:@project_membership_search).results
        ).to contain_exactly(
          creator_membership,
          architect_membership,
          builder_membership
        )
      end
    end
  end

  def result_names
    search_results.map(&:display_name)
  end

  def result_roles
    search_results.map { |membership| membership.role_list.to_a.join(", ") }
  end

  def result_accesses
    search_results.map(&:access)
  end

  def result_statuses
    search_results.map(&:status)
  end

  def search_results
    controller.instance_variable_get(:@project_membership_search).results
  end
end
