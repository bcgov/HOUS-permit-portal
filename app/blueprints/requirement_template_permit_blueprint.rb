class RequirementTemplatePermitBlueprint < Blueprinter::Base
  identifier :id

  fields :nickname, :description

  field :explainer_published do |template|
    template.explainer&.published? || false
  end
end
