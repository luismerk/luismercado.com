module Apa
  class TeamPlayer < ApplicationRecord
    belongs_to :team
    has_many :player_stat_snapshots, dependent: :restrict_with_error

    validates :name, presence: true, length: { maximum: 80 }
    validates :skill_level, inclusion: { in: 2..7 }, allow_nil: true
  end
end
