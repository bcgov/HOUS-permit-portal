# frozen_string_literal: true

class ReindexProjectMembershipsForColumnSort < ActiveRecord::Migration[7.2]
  def up
    ProjectMembership.reindex
  end

  def down
    raise ActiveRecord::IrreversibleMigration
  end
end
