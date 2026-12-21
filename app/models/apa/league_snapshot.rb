module Apa
  # A published, owner-scoped read model. No credentials or raw provider responses.
  class LeagueSnapshot < ApplicationRecord
    belongs_to :owner, class_name: "Apa::User", inverse_of: :league_snapshot
    validates :synced_at, presence: true
  end
end
