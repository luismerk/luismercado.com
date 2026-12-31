require 'time'

module Apa
  # Append-only, conditional forecast, not a saved lineup or official match result.
  class PredictionSnapshot < ApplicationRecord
    EXTERNAL_ID = /\A[1-9][0-9]{0,19}\z/
    STRATEGIES = %w[points margin win loss safe upside].freeze

    belongs_to :owner, class_name: 'Apa::User', inverse_of: :prediction_snapshots

    validates :team_external_id, :opponent_team_external_id, :match_external_id, format: { with: EXTERNAL_ID }
    validates :model_version, presence: true, length: { maximum: 80 }
    validates :strategy, inclusion: { in: STRATEGIES }
    validates :lineup_approach, inclusion: { in: %w[best rotation] }
    validates :allow_conditional, inclusion: { in: [true, false] }
    validates :match_external_id, uniqueness: {
      scope: %i[owner_id team_external_id model_version strategy lineup_approach allow_conditional]
    }
    validates :win_probability, :tie_probability, :loss_probability, numericality: { in: 0..1 }
    validates :scheduled_start_at, presence: true
    before_validation :set_capture_time, on: :create
    before_create :set_capture_time
    validate :validate_owner_schedule, on: :create
    validate :validate_payload

    def readonly?
      persisted? || super
    end

    def delete
      raise ActiveRecord::ReadOnlyRecord, 'Forecast snapshots are immutable' if persisted?

      super
    end

    private

    def set_capture_time
      self.captured_at = Time.current
    end

    def validate_owner_schedule
      team = Array(owner&.league_snapshot&.teams).find do |row|
        row['external_id'].to_s == team_external_id && row['in_latest_sync'] == true
      end
      unless owner&.captain_tools? && team
        errors.add(:team_external_id, "must belong to the owner's current synchronized teams")
        return
      end

      match = Array(team.dig('schedule', 'matches')).find { |row| row['external_id'].to_s == match_external_id }
      sides = [match&.dig('home', 'external_id').to_s, match&.dig('away', 'external_id').to_s]
      start = parse_start(match&.fetch('starts_at', nil))
      unless match && team_external_id != opponent_team_external_id &&
             sides.sort == [team_external_id, opponent_team_external_id].map(&:to_s).sort &&
             start && start == scheduled_start_at && start > captured_at &&
             match['status'] != 'COMPLETED' && match['scored'] != true && match['scores'].blank?
        errors.add(:match_external_id, "must identify an unscored future match on the owner's schedule")
        return
      end

      validate_roster(team['players'], 'own')
      validate_roster(team.dig('opponent_rosters', opponent_team_external_id, 'players'), 'opponent')
    end

    def parse_start(value)
      Time.iso8601(value) if value.is_a?(String)
    rescue ArgumentError
      nil
    end

    def validate_roster(players, side)
      return unless matchups.is_a?(Array)

      roster = Array(players).index_by { |player| player['alias_external_id'].to_s }
      matchups.each do |pair|
        next unless pair.is_a?(Hash)

        player = roster[pair["#{side}_alias_external_id"]]
        skill = player&.fetch('skill_level', nil)
        expected = skill.is_a?(Integer) && (2..7).cover?(skill) ? skill : (3 if skill.nil? || skill == 0)
        unless player && expected && pair["#{side}_skill_level"] == expected
          errors.add(:matchups, "#{side} roster identity or skill does not match synchronized data")
          break
        end
      end
    end

    def validate_payload
      payload = PredictionSnapshotPayload.new(matchups, score_distribution)
      unless payload.valid?
        errors.add(:matchups,
                   'must contain five legal distinct pairings and their consistent integer-score distribution')
        return
      end

      if !allow_conditional && matchups.none? { |pair| pair['own_sample_size'].positive? }
        errors.add(:matchups, 'must include own-player evidence unless conditional scenarios are enabled')
      end

      %i[win_probability tie_probability loss_probability].zip(payload.probabilities).each do |attribute, expected|
        actual = public_send(attribute)
        unless actual && (actual - expected).abs < 0.000001
          errors.add(attribute,
                     'does not match the score distribution')
        end
      end
    end
  end
end
