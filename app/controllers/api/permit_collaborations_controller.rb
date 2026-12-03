class Api::PermitCollaborationsController < Api::ApplicationController
  before_action :set_permit_collaboration, only: %i[reinvite destroy]

  def destroy
    authorize @permit_collaboration

    if @permit_collaboration.discard
      render_success @permit_collaboration,
                     "permit_collaboration.destroy_success",
                     {
                       blueprint: PermitCollaborationBlueprint,
                       blueprint_opts: {
                         current_user: current_user
                       }
                     }
    else
      render_error "permit_collaboration.destroy_error",
                   message_opts: {
                     error_message:
                       @permit_collaboration.errors.full_messages.join(", ")
                   }
    end
  end

  def reinvite
    authorize @permit_collaboration

    # Resends the review collaboration email. Registration reinvite for an
    # unconfirmed or discarded reviewer is not supported here yet.
    begin
      PermitCollaboration::CollaborationManagementService.new(
        @permit_collaboration.permit_application
      ).reinvite!(@permit_collaboration)

      render_success @permit_collaboration,
                     "permit_collaboration.re_invite_success",
                     {
                       blueprint: PermitCollaborationBlueprint,
                       blueprint_opts: {
                         view: :base,
                         current_user: current_user
                       }
                     }
    rescue PermitCollaborationError => e
      render_error "permit_collaboration.re_invite_error",
                   message_opts: {
                     error_message: e.message
                   }
    end
  end

  private

  def set_permit_collaboration
    @permit_collaboration = PermitCollaboration.kept.find(params[:id])
    ensure_in_sandbox!(@permit_collaboration.permit_application)
  end
end
