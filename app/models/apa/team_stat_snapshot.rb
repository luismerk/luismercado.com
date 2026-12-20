module Apa
  class TeamStatSnapshot < ApplicationRecord
    belongs_to :team
    has_many :player_stat_snapshots, dependent: :destroy

    validates :session_label, presence: true, length: { maximum: 80 }
    validates :recorded_on, presence: true, uniqueness: { scope: [:team_id, :session_label] }
    validates :session_points, numericality: { only_integer: true, in: 0..100_000 }, allow_nil: true
  end
end
