# frozen_string_literal: true

class RemoveViewedAtFromPermitApplications < ActiveRecord::Migration[7.2]
  def change
    remove_column :permit_applications, :viewed_at, :datetime
  end
end
