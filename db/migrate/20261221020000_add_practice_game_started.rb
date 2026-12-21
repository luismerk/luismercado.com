class AddPracticeGameStarted < ActiveRecord::Migration[8.1]
  def up
    add_column :apa_practice_matches, :game_started, :boolean, default: false, null: false
    execute <<~SQL
      UPDATE apa_practice_matches SET game_started = TRUE
      WHERE innings > 0 OR player_defensive_shots > 0 OR opponent_defensive_shots > 0
        OR player_scratches > 0 OR opponent_scratches > 0 OR point_order <> '' OR turn_start IS NOT NULL
    SQL
  end

  def down
    remove_column :apa_practice_matches, :game_started
  end
end
