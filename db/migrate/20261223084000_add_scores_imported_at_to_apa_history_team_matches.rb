class AddScoresImportedAtToApaHistoryTeamMatches < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_history_team_matches, :scores_imported_at, :datetime
  end
end
