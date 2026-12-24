class AddApaDivisionRecoveryState < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_history_sessions, :division_recovery_state, :jsonb, default: {}, null: false
    add_column :apa_history_sessions, :division_recovery_completed_at, :datetime
  end
end
