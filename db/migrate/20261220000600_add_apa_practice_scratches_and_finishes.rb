class AddApaPracticeScratchesAndFinishes < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_practice_matches, :track_scratches, :boolean, null: false, default: false
    add_column :apa_practice_matches, :player_scratches, :integer, null: false, default: 0
    add_column :apa_practice_matches, :opponent_scratches, :integer, null: false, default: 0
    add_check_constraint :apa_practice_matches,
                         'player_scratches BETWEEN 0 AND 10000 AND opponent_scratches BETWEEN 0 AND 10000 AND (track_scratches OR (player_scratches = 0 AND opponent_scratches = 0))',
                         name: 'apa_practice_live_scratches'
    # Null means the totals were not recorded, rather than zero scratches.
    add_column :apa_practice_games, :player_scratches, :integer
    add_column :apa_practice_games, :opponent_scratches, :integer
    add_column :apa_practice_games, :finish_reason, :string
    add_check_constraint :apa_practice_games,
                         '(player_scratches IS NULL AND opponent_scratches IS NULL) OR (player_scratches IS NOT NULL AND opponent_scratches IS NOT NULL AND player_scratches BETWEEN 0 AND 10000 AND opponent_scratches BETWEEN 0 AND 10000)',
                         name: 'apa_practice_game_scratches'
    add_check_constraint :apa_practice_games,
                         "finish_reason IS NULL OR finish_reason = 'eight_made' OR finish_reason = 'eight_scratch' OR finish_reason = 'eight_wrong_pocket' OR finish_reason = 'eight_on_break'",
                         name: 'apa_practice_finish_reason'
    add_check_constraint :apa_practice_games,
                         "finish_reason IS DISTINCT FROM 'eight_scratch' OR player_scratches IS NULL OR (winner = 'player' AND opponent_scratches >= 1) OR (winner = 'opponent' AND player_scratches >= 1)",
                         name: 'apa_practice_terminal_scratch'
  end
end
