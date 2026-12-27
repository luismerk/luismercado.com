class AddCurrentTurnStartedAtToApaPracticeMatches < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_practice_matches, :current_turn_started_at, :datetime
  end
end
