class CreateApaLeagueSnapshots < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_league_snapshots do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }, index: { unique: true }
      t.jsonb :teams, null: false, default: []
      t.datetime :synced_at, null: false
      t.timestamps
      t.check_constraint "jsonb_typeof(teams) = 'array'", name: "apa_league_snapshots_teams_array"
    end
  end
end
