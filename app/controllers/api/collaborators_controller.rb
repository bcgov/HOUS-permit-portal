class Api::CollaboratorsController < Api::ApplicationController
  include Api::Concerns::Search::Collaborators

  before_action :set_jurisdiction, only: [:collaborator_search]
  skip_after_action :verify_authorized, only: [:collaborator_search]

  def collaborator_search
    perform_collaborator_search
    authorized_results =
      apply_search_authorization(
        @collaborator_search.results,
        "collaborator_search"
      )
    render_success authorized_results,
                   nil,
                   {
                     meta: page_meta(@collaborator_search),
                     blueprint: CollaboratorBlueprint,
                     blueprint_opts: {
                       current_user: current_user
                     }
                   }
  end

  private

  def set_jurisdiction
    @jurisdiction = Jurisdiction.find(params[:jurisdiction_id])
  end
end
