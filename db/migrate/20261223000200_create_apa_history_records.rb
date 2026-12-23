class CreateApaHistoryRecords < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_history_sessions do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }
      t.string :external_id, null: false
      t.string :name, null: false
      t.integer :year, null: false
      t.timestamps
      t.index ["owner_id","external_id"], unique: true, name: "apa_hist_sessions_identity"
    end

    create_table :apa_history_players do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }
      t.string :alias_external_id, null: false
      t.string :name, null: false
      t.timestamps
      t.index ["owner_id","alias_external_id"], unique: true, name: "apa_hist_players_identity"
    end

    create_table :apa_history_teams do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }
      t.references :session, null: false, foreign_key: { to_table: :apa_history_sessions }
      t.string :external_id, null: false
      t.string :name, null: false
      t.timestamps
      t.index ["owner_id","external_id"], unique: true, name: "apa_hist_teams_identity"
    end

    create_table :apa_history_memberships do |t|
      t.references :team, null: false, foreign_key: { to_table: :apa_history_teams }
      t.references :player, null: false, foreign_key: { to_table: :apa_history_players }
      t.string :external_id, null: false
      t.timestamps
      t.index ["team_id","external_id"], unique: true, name: "apa_hist_memberships_identity"
    end

    create_table :apa_history_team_matches do |t|
      t.references :session, null: false, foreign_key: { to_table: :apa_history_sessions }
      t.references :home_team, null: false, foreign_key: { to_table: :apa_history_teams }
      t.references :away_team, null: false, foreign_key: { to_table: :apa_history_teams }
      t.string :external_id, null: false
      t.integer :week
      t.datetime :starts_at
      t.integer :home_points
      t.integer :away_points
      t.timestamps
      t.index ["session_id","external_id"], unique: true, name: "apa_hist_team_matches_identity"
    end

    create_table :apa_history_player_matches do |t|
      t.references :team_match, null: false, foreign_key: { to_table: :apa_history_team_matches }
      t.references :home_membership, null: false, foreign_key: { to_table: :apa_history_memberships }
      t.references :away_membership, null: false, foreign_key: { to_table: :apa_history_memberships }
      t.integer :position, null: false
      t.integer :home_skill_level, null: false
      t.integer :away_skill_level, null: false
      t.integer :home_racks, null: false
      t.integer :away_racks, null: false
      t.integer :home_points, null: false
      t.integer :away_points, null: false
      t.string :winner_side, null: false
      t.timestamps
      t.index ["team_match_id","position"], unique: true, name: "apa_hist_player_matches_identity"
    end

    create_table :apa_history_games do |t|
      t.references :player_match, null: false, foreign_key: { to_table: :apa_history_player_matches }
      t.integer :number, null: false
      t.string :winner_side
      t.string :breaker_side
      t.integer :innings
      t.integer :home_defenses
      t.integer :away_defenses
      t.timestamps
      t.index ["player_match_id","number"], unique: true, name: "apa_hist_games_identity"
    end

  end
end
