class CreateApaTeamSessionResults < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_team_session_results do |t|
      t.references :team, null: false, foreign_key: { to_table: :apa_teams }
      t.integer :year, null: false
      t.string :season, null: false
      t.integer :session_points
      t.integer :matches_played
      t.integer :matches_won
      t.integer :matches_tied
      t.integer :division_rank
      t.timestamps
      t.index %i[team_id year season], unique: true, name: 'apa_team_session_results_unique'
      t.check_constraint "year BETWEEN 1979 AND 2100 AND season IN ('spring', 'summer', 'fall')",
                         name: 'apa_history_valid_session'
      t.check_constraint 'session_points IS NULL OR session_points BETWEEN 0 AND 100000',
                         name: 'apa_history_valid_points'
      t.check_constraint 'division_rank IS NULL OR division_rank BETWEEN 1 AND 1000', name: 'apa_history_valid_rank'
      t.check_constraint '(matches_played IS NULL AND matches_won IS NULL AND matches_tied IS NULL) OR (matches_played IS NOT NULL AND matches_won IS NOT NULL AND matches_played BETWEEN 0 AND 10000 AND matches_won BETWEEN 0 AND matches_played AND (matches_tied IS NULL OR matches_tied BETWEEN 0 AND matches_played - matches_won))',
                         name: 'apa_history_valid_matches'
      t.check_constraint 'session_points IS NOT NULL OR matches_played IS NOT NULL OR division_rank IS NOT NULL',
                         name: 'apa_history_has_data'
    end
  end
end
