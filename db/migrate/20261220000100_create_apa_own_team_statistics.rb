class CreateApaOwnTeamStatistics < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_teams do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }
      t.string :name, limit: 80, null: false
      t.timestamps
      t.index %i[owner_id name], unique: true
      t.check_constraint 'length(btrim(name)) > 0', name: 'apa_teams_nonempty_name'
    end

    create_table :apa_team_players do |t|
      t.references :team, null: false, foreign_key: { to_table: :apa_teams }
      t.string :name, limit: 80, null: false
      t.integer :skill_level
      t.timestamps
      t.check_constraint 'length(btrim(name)) > 0', name: 'apa_team_players_nonempty_name'
      t.check_constraint 'skill_level IS NULL OR skill_level BETWEEN 2 AND 7', name: 'apa_team_players_valid_skill'
    end

    create_table :apa_team_stat_snapshots do |t|
      t.references :team, null: false, foreign_key: { to_table: :apa_teams }
      t.string :session_label, limit: 80, null: false
      t.date :recorded_on, null: false
      t.integer :session_points
      t.timestamps
      t.index %i[team_id session_label recorded_on], unique: true, name: 'apa_team_stats_unique_date'
      t.check_constraint 'length(btrim(session_label)) > 0', name: 'apa_team_stats_nonempty_session'
      t.check_constraint 'session_points IS NULL OR session_points BETWEEN 0 AND 100000',
                         name: 'apa_team_stats_valid_points'
    end

    create_table :apa_player_stat_snapshots do |t|
      t.references :team_stat_snapshot, null: false, foreign_key: { to_table: :apa_team_stat_snapshots },
                                        index: { name: 'apa_player_stats_on_snapshot' }
      t.references :team_player, null: false, foreign_key: { to_table: :apa_team_players }
      t.integer :skill_level
      t.integer :matches_played
      t.integer :matches_won
      t.timestamps
      t.index %i[team_stat_snapshot_id team_player_id], unique: true, name: 'apa_player_stats_unique_player'
      t.check_constraint 'skill_level IS NULL OR skill_level BETWEEN 2 AND 7', name: 'apa_player_stats_valid_skill'
      t.check_constraint '(matches_played IS NULL AND matches_won IS NULL) OR (matches_played IS NOT NULL AND matches_won IS NOT NULL AND matches_played BETWEEN 0 AND 10000 AND matches_won BETWEEN 0 AND matches_played)',
                         name: 'apa_player_stats_valid_matches'
    end
  end
end
