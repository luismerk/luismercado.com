class AddApaPracticeBreakers < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_practice_matches, :breaker_override, :string
    add_column :apa_practice_games, :breaker, :string
    add_check_constraint :apa_practice_matches,
                         "breaker_override IS NULL OR breaker_override = 'player' OR breaker_override = 'opponent'",
                         name: 'apa_practice_breaker_override'
    add_check_constraint :apa_practice_games,
                         "breaker IS NULL OR breaker = 'player' OR breaker = 'opponent'",
                         name: 'apa_practice_game_breaker'
  end
end
