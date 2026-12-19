class AddApaInvitations < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_users, :role, :string, default: "member", null: false
    add_check_constraint :apa_users, "role IN ('member', 'admin')", name: "apa_users_valid_role"

    create_table :apa_invitations do |t|
      t.string :email_address, null: false
      t.string :role, null: false
      t.string :token_digest, null: false
      t.datetime :expires_at, null: false
      t.datetime :accepted_at
      t.datetime :delivered_at
      t.timestamps
      t.index :email_address, unique: true
      t.index :token_digest, unique: true
      t.check_constraint "role IN ('member', 'admin')", name: "apa_invitations_valid_role"
    end
  end
end
