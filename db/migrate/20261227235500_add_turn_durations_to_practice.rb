class AddTurnDurationsToPractice < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_practice_matches, :turn_durations, :jsonb, default: [], null: false
    add_column :apa_practice_games, :turn_durations, :jsonb, default: [], null: false
  end
end
