class CreateApaPasswordResetLimits < ActiveRecord::Migration[8.1]
  def change
    create_table :apa_password_reset_limits do |t|
      t.string :bucket, null: false
      t.datetime :expires_at, null: false
      t.integer :attempts, null: false, default: 0
      t.index :bucket, unique: true
      t.index :expires_at
    end
  end
end
