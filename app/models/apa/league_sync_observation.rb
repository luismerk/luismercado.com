module Apa
  class LeagueSyncObservation < ApplicationRecord
    belongs_to :owner, class_name: "Apa::User", inverse_of: :league_sync_observations
    validates :synced_at, presence: true
  end
end
