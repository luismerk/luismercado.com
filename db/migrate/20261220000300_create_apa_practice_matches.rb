class CreateApaPracticeMatches < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_practice_matches do |t|
      t.references :user, null: false, foreign_key: { to_table: :apa_users }
      t.string :opponent_name, null: false, limit: 80
      t.date :played_on, null: false
      t.integer :player_race_to
      t.integer :opponent_race_to
      t.boolean :manually_finished, null: false, default: false
      t.integer :innings, null: false, default: 0
      t.integer :player_defensive_shots, null: false, default: 0
      t.integer :opponent_defensive_shots, null: false, default: 0
      t.integer :revision, null: false, default: 0
      t.timestamps
      t.index %i[user_id played_on]
      t.check_constraint '(player_race_to IS NULL AND opponent_race_to IS NULL) OR (player_race_to IS NOT NULL AND opponent_race_to IS NOT NULL AND player_race_to BETWEEN 1 AND 99 AND opponent_race_to BETWEEN 1 AND 99)',
                         name: 'apa_practice_valid_race'
      t.check_constraint 'NOT manually_finished OR player_race_to IS NULL', name: 'apa_practice_manual_finish'
      t.check_constraint 'length(trim(opponent_name)) > 0', name: 'apa_practice_opponent_present'
      t.check_constraint 'innings BETWEEN 0 AND 10000 AND player_defensive_shots BETWEEN 0 AND 10000 AND opponent_defensive_shots BETWEEN 0 AND 10000',
                         name: 'apa_practice_match_counts'
    end

    create_table :apa_practice_games do |t|
      t.references :practice_match, null: false, foreign_key: { to_table: :apa_practice_matches }
      t.integer :game_number, null: false
      t.string :winner, null: false
      t.integer :innings, null: false
      t.integer :player_defensive_shots, null: false
      t.integer :opponent_defensive_shots, null: false
      t.timestamps
      t.index %i[practice_match_id game_number], unique: true
      t.check_constraint "game_number > 0 AND winner IN ('player', 'opponent')", name: 'apa_practice_game_result'
      t.check_constraint 'innings BETWEEN 0 AND 10000 AND player_defensive_shots BETWEEN 0 AND 10000 AND opponent_defensive_shots BETWEEN 0 AND 10000',
                         name: 'apa_practice_game_counts'
    end
  end
end
