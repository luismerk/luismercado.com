module Apa
  class HistoryDiscoveryCheckpoint < ApplicationRecord
    self.table_name = "apa_history_discovery_checkpoints"
    belongs_to :owner, class_name: "Apa::User"
    validates :alias_external_id, presence: true, uniqueness: { scope: :owner_id }
  end
end
