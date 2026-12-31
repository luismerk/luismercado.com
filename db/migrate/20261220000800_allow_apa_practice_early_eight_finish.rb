class AllowApaPracticeEarlyEightFinish < ActiveRecord::Migration[8.1]
  OLD_CONDITION = "finish_reason IS NULL OR finish_reason = 'eight_made' OR finish_reason = 'eight_scratch' OR finish_reason = 'eight_wrong_pocket' OR finish_reason = 'eight_on_break'".freeze

  def change
    remove_check_constraint :apa_practice_games, OLD_CONDITION, name: 'apa_practice_finish_reason'
    add_check_constraint :apa_practice_games,
                         "#{OLD_CONDITION} OR finish_reason = 'eight_early'",
                         name: 'apa_practice_finish_reason'
  end
end
