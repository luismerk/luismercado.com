module Apa
  class HistoryTeam < ApplicationRecord
    self.table_name = "apa_history_teams"

    belongs_to :owner, class_name: "Apa::User"
    belongs_to :session, class_name: "Apa::HistorySession"
    validates :external_id, presence: true, uniqueness: { scope: :owner_id }
    validates :name, presence: true
    validate { errors.add(:session, "must belong to owner") if session && session.owner_id != owner_id }
  end
end
