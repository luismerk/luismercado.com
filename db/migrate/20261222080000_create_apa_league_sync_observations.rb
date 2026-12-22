class CreateApaLeagueSyncObservations < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_league_sync_observations do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }, index: false
      t.datetime :synced_at, null: false
      t.jsonb :teams, null: false, default: []
      t.timestamps
      t.index [:owner_id, :synced_at]
      t.check_constraint "jsonb_typeof(teams) = 'array'", name: "apa_league_sync_observations_teams_array"
    end
  end
end
