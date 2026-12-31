class CreateApaMatchPlans < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_match_plans do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }
      t.string :team_external_id, null: false
      t.string :match_external_id, null: false
      t.jsonb :availability, null: false, default: {}
      t.jsonb :required_player_ids, null: false, default: []
      t.jsonb :lineup_player_ids, null: false, default: []
      t.timestamps
    end
    add_index :apa_match_plans, %i[owner_id team_external_id match_external_id], unique: true,
                                                                                 name: 'index_apa_match_plans_on_owner_team_match'
  end
end
