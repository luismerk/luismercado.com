class AddApaPracticeNineBall < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_practice_matches, :game_type, :string, null: false, default: 'eight_ball'
    add_column :apa_practice_matches, :race_unit, :string, null: false, default: 'racks'
    add_check_constraint :apa_practice_matches,
                         "(game_type = 'eight_ball' AND race_unit = 'racks') OR (game_type = 'nine_ball' AND race_unit IN ('racks', 'points'))", name: 'apa_practice_game_type'
    # Each character represents one scoring event; a completed 9-ball rack
    # ends with two points for the player who pocketed the 9.
    add_column :apa_practice_matches, :point_order, :string, limit: 8, default: '', null: false
    add_column :apa_practice_games, :point_order, :string, limit: 10, default: '', null: false
    add_check_constraint :apa_practice_matches, "point_order ~ '^[12]{0,8}$'", name: 'apa_practice_live_point_order'
    add_check_constraint :apa_practice_games, "point_order = '' OR point_order ~ '^[12]{0,8}(11|22)$'",
                         name: 'apa_practice_rack_point_order'
  end
end
