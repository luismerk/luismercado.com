class AddPracticeShootingTurns < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_practice_matches, :turn_start, :string
    add_column :apa_practice_matches, :half_inning, :boolean, default: false, null: false
    add_column :apa_practice_games, :turn_start, :string
    add_column :apa_practice_games, :half_inning, :boolean, default: false, null: false
  end
end
