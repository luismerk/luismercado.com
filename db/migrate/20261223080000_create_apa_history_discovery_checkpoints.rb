class CreateApaHistoryDiscoveryCheckpoints < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_history_discovery_checkpoints do |t|
      t.references :owner, null: false, foreign_key: { to_table: :apa_users }
      t.string :alias_external_id, null: false
      t.jsonb :sessions, null: false, default: []
      t.jsonb :completed_session_ids, null: false, default: []
      t.datetime :discovered_at
      t.timestamps
    end
    add_index :apa_history_discovery_checkpoints, %i[owner_id alias_external_id], unique: true,
                                                                                  name: 'idx_apa_history_discovery_owner_alias'
  end
end
