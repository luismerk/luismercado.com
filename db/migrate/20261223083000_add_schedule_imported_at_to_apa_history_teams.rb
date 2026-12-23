class AddScheduleImportedAtToApaHistoryTeams < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_history_teams, :schedule_imported_at, :datetime
  end
end
