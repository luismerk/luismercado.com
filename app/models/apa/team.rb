module Apa
  class Team < ApplicationRecord
    belongs_to :owner, class_name: "Apa::User", inverse_of: :teams
    has_many :team_session_results, dependent: :destroy
    has_many :team_stat_snapshots, dependent: :destroy
    has_many :team_players, dependent: :destroy

    validates :name, presence: true, length: { maximum: 80 }, uniqueness: { scope: :owner_id }
  end
end
