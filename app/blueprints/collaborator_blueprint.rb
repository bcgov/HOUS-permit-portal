# frozen_string_literal: true

class CollaboratorBlueprint < Blueprinter::Base
  identifier :id
  fields :jurisdiction_id

  field :user do |collaborator, options|
    UserBlueprint.render_as_hash(
      collaborator.user,
      view: :collaborator,
      current_user: options[:current_user],
      collaborator_jurisdiction_id: collaborator.jurisdiction_id
    )
  end
end
