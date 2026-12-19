class CreateApaUsers < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_users do |t|
      t.string :email_address, null: false
      t.string :password_digest, null: false
      t.timestamps
    end
    add_index :apa_users, :email_address, unique: true
  end
end
