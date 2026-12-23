module Apa
  class HistorySession < ApplicationRecord
    self.table_name = "apa_history_sessions"

    belongs_to :owner, class_name: "Apa::User"
    validates :external_id, presence: true, uniqueness: { scope: :owner_id }
    validates :name, :year, presence: true
  end
end
