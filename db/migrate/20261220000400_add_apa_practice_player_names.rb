class AddApaPracticePlayerNames < ActiveRecord::Migration[8.1]
  def up
    add_column :apa_users, :practice_display_name, :string, limit: 80, default: 'Me', null: false
    add_column :apa_practice_matches, :player_name, :string, limit: 80, default: 'Me', null: false
    add_column :apa_practice_games, :player_name, :string, limit: 80
    add_column :apa_practice_games, :opponent_name, :string, limit: 80
    execute <<~SQL
      UPDATE apa_practice_games AS games
      SET player_name = matches.player_name, opponent_name = matches.opponent_name
      FROM apa_practice_matches AS matches
      WHERE games.practice_match_id = matches.id
    SQL
    change_column_null :apa_practice_games, :player_name, false
    change_column_null :apa_practice_games, :opponent_name, false
    add_check_constraint :apa_practice_matches, 'length(trim(player_name)) > 0', name: 'apa_practice_player_present'
    add_check_constraint :apa_practice_games, 'length(trim(player_name)) > 0 AND length(trim(opponent_name)) > 0',
                         name: 'apa_practice_game_players_present'
  end

  def down
    remove_check_constraint :apa_practice_games, name: 'apa_practice_game_players_present'
    remove_check_constraint :apa_practice_matches, name: 'apa_practice_player_present'
    remove_column :apa_practice_games, :opponent_name
    remove_column :apa_practice_games, :player_name
    remove_column :apa_practice_matches, :player_name
    remove_column :apa_users, :practice_display_name
  end
end
