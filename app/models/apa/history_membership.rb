module Apa
  class HistoryMembership < ApplicationRecord
    self.table_name = "apa_history_memberships"

    belongs_to :team, class_name: "Apa::HistoryTeam"
    belongs_to :player, class_name: "Apa::HistoryPlayer"
    validates :external_id, presence: true, uniqueness: { scope: :team_id }
    validate { errors.add(:player, "must belong to team owner") if team && player && team.owner_id != player.owner_id }
  end
end
