class CreateApaLoginSessions < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_login_sessions do |t|
      t.references :user, null: false, foreign_key: { to_table: :apa_users }
      t.string :token_digest, null: false
      t.datetime :expires_at, null: false
      t.timestamps
    end
    add_index :apa_login_sessions, :token_digest, unique: true
    add_index :apa_login_sessions, :expires_at
  end
end
