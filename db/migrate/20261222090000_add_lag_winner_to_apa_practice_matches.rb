class AddLagWinnerToApaPracticeMatches < ActiveRecord::Migration[8.1]
  def change
    add_column :apa_practice_matches, :lag_winner_name, :string, limit: 80
  end
end
