class AddProjectMeetingNoteAddedNotificationPreferences < ActiveRecord::Migration[
  7.2
]
  def change
    change_table :preferences, bulk: true do |t|
      t.boolean :enable_email_project_meeting_note_added_notification,
                default: true
      t.boolean :enable_in_app_project_meeting_note_added_notification,
                default: true
    end
  end
end
