module Apa
  class HistoryPlayer < ApplicationRecord
    self.table_name = "apa_history_players"

    belongs_to :owner, class_name: "Apa::User"
    validates :alias_external_id, presence: true, uniqueness: { scope: :owner_id }
    validates :name, presence: true
  end
end
