module Api::Concerns::Search::ProjectMemberships
  extend ActiveSupport::Concern

  # Pending becomes expired after INVITATION_EXPIRY with no write, so status
  # cannot be stored on the document.
  STATUS_SORT_SCRIPT =
    "if (doc['active'].size() == 0 || !doc['active'].value) { " \
      "if (doc['invitation_sent_at_seconds'].size() > 0 && " \
      "doc['invitation_sent_at_seconds'].value > 0 && " \
      "doc['invitation_sent_at_seconds'].value < params.expired_before) { " \
      "return 'expired'; } return 'pending'; } return 'active';".freeze

  SORT_FIELDS = {
    "name" => "name",
    "role" => "role_sort",
    "access" => "access_sort"
  }.freeze

  def perform_project_membership_search
    @project_membership_search =
      ProjectMembership.search(
        people_query,
        where: membership_where,
        match: :word_start,
        fields: [{ name: :word_start }],
        order: membership_order,
        page: people_page,
        per_page: people_per_page,
        includes: [:user]
      )
  end

  def project_people_meta
    {
      total_pages: @project_membership_search.total_pages,
      total_count: @project_membership_search.total_count,
      current_page: @project_membership_search.current_page,
      per_page: @project_membership_search.limit_value,
      role_tags: project_role_tags,
      primary_contact_name: primary_contact_name,
      alternate_contact_names: alternate_contact_names
    }
  end

  private

  def project_membership_search_params
    params.permit(
      :query,
      :page,
      :per_page,
      filters: {
        access: [],
        role_tags: []
      },
      sort: %i[field direction]
    )
  end

  def membership_order
    sort = project_membership_search_params[:sort]
    direction = sort&.dig(:direction).to_s
    return default_membership_order unless %w[asc desc].include?(direction)

    if sort[:field] == "status"
      {
        _script: {
          type: "string",
          script: {
            source: STATUS_SORT_SCRIPT,
            params: {
              expired_before: ProjectMembership::INVITATION_EXPIRY.ago.to_i
            }
          },
          order: direction
        }
      }
    elsif (field = SORT_FIELDS[sort[:field]])
      { field => { order: direction, unmapped_type: "long" } }
    else
      default_membership_order
    end
  end

  def default_membership_order
    { created_at: { order: :asc, unmapped_type: "long" } }
  end

  def people_query
    project_membership_search_params[:query].presence || "*"
  end

  def people_page
    page = project_membership_search_params[:page].presence || 1
    [page.to_i, 1].max
  end

  def people_per_page
    raw =
      project_membership_search_params[:per_page].presence ||
        Kaminari.config.default_per_page
    size = raw.to_i
    size.positive? ? size : Kaminari.config.default_per_page
  end

  def membership_filters
    raw = project_membership_search_params[:filters]
    return {} if raw.blank?

    raw.to_h.deep_symbolize_keys.compact_blank
  end

  def membership_where
    where = { permit_project_id: @permit_project.id }
    filters = membership_filters
    where[:access] = filters[:access] if filters[:access].present?
    where[:role_tags] = filters[:role_tags] if filters[:role_tags].present?
    unless project_access.view_invitations? || review_staff_for_project?
      where[:id] = @permit_project
        .project_memberships
        .where.not(user_id: nil)
        .ids
    end
    where
  end

  # Limited members do not see pending or expired invites. Review staff for
  # this jurisdiction do: the inbox People tab is the same list, view only.
  def project_access
    @project_access ||= pundit_user.access.on(@permit_project)
  end

  def review_staff_for_project?
    current_user&.review_staff? &&
      current_user.member_of?(@permit_project.jurisdiction_id)
  end

  def primary_contact_name
    ProjectMembership
      .includes(:user)
      .where.not(user_id: nil)
      .find_by(
        permit_project_id: @permit_project.id,
        contact_designation: :primary
      )
      &.user
      &.name
  end

  def alternate_contact_names
    ProjectMembership
      .includes(:user)
      .where.not(user_id: nil)
      .where(
        permit_project_id: @permit_project.id,
        contact_designation: :alternate
      )
      .order(:created_at)
      .map { |membership| membership.user.name }
  end

  def project_role_tags
    ProjectMembership
      .where(permit_project_id: @permit_project.id)
      .flat_map { |membership| membership.role_list.to_a }
      .uniq
      .sort
  end
end
