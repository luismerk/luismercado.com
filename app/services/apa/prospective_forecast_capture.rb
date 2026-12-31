require 'time'

module Apa
  # Internal service only. No endpoint, job, callback or scheduler invokes this.
  class ProspectiveForecastCapture
    MODEL_VERSION = 'two-sided-empirical-v3-objective-ranking'
    class Ineligible < StandardError; end

    def initialize(owner:, runner: ProspectiveForecastRunner.new)
      @owner = owner
      @runner = runner
    end

    def call(team_external_id:, match_external_id:, strategy: 'points', allow_conditional: false)
      unless PredictionSnapshot::STRATEGIES.include?(strategy) && [true, false].include?(allow_conditional)
        raise Ineligible, 'Invalid forecast scenario'
      end

      @owner.with_lock do
        raise Ineligible, 'Captain access required' unless @owner.captain_tools?

        cutoff = Time.current
        teams = Array(@owner.reload.league_snapshot&.teams)
        team, match, opponent, start = eligible_match(teams, team_external_id, match_external_id, cutoff)
        identity = {
          team_external_id: team_external_id, match_external_id: match_external_id,
          model_version: MODEL_VERSION, strategy: strategy, lineup_approach: 'best', allow_conditional: allow_conditional
        }
        existing = @owner.prediction_snapshots.find_by(identity)
        return existing if existing

        plan = @owner.match_plans.find_by(team_external_id: team_external_id, match_external_id: match_external_id)
        # Only verified normalized official history enters the prospective cohort.
        # Legacy snapshot history lacks reliable import-cutoff metadata.
        clean_teams = teams.map { |row| row.except('match_score_history') }
        evidence = HistoryEvidence.new(owner: @owner).call(teams: teams, verified_before: cutoff)
        evidence.delete(match_external_id)
        payload = @runner.call(
          teams: clean_teams, team: team.except('match_score_history'), match: match,
          normalizedHistory: evidence, asOf: (cutoff.to_f * 1000).floor,
          strategy: strategy, allowConditional: allow_conditional,
          unavailable: (plan&.availability || {}).select { |_, state| state == 'unavailable' }.keys,
          required: plan&.required_player_ids || []
        )
        return nil unless payload
        unless payload.is_a?(Hash) && payload['model_version'] == MODEL_VERSION
          raise ProspectiveForecastRunner::Unavailable, 'Unexpected forecast model version'
        end

        # Sync and plan saves lock the same owner. Recheck the clock and imported
        # results after calculation; never persist a forecast after play begins.
        eligible_match(teams, team_external_id, match_external_id, Time.current)
        attributes = payload.slice('matchups', 'score_distribution', 'win_probability', 'tie_probability',
                                   'loss_probability')
        create_snapshot(identity, attributes.merge(opponent_team_external_id: opponent, scheduled_start_at: start))
      end
    end

    private

    def eligible_match(teams, team_id, match_id, now)
      unless [team_id, match_id].all? { |id| id.is_a?(String) && id.match?(PredictionSnapshot::EXTERNAL_ID) }
        raise Ineligible, 'Invalid team or match identity'
      end

      team = teams.find { |row| row['external_id'] == team_id && row['in_latest_sync'] == true }
      match = Array(team&.dig('schedule', 'matches')).find { |row| row['external_id'] == match_id }
      sides = [match&.dig('home', 'external_id'), match&.dig('away', 'external_id')]
      opponent = (sides - [team_id]).first
      start = Time.iso8601(match['starts_at']) if match && match['starts_at'].is_a?(String)
      unless team && match && sides.include?(team_id) && opponent.present? && opponent != team_id &&
             start && start > now && match['status'] != 'COMPLETED' && match['scored'] != true &&
             match['scores'].blank? && !imported_result?(match_id)
        raise Ineligible, 'Match must be owned, scheduled, unscored and in the future'
      end

      [team, match, opponent, start]
    rescue ArgumentError
      raise Ineligible, 'Invalid scheduled start'
    end

    def imported_result?(match_id)
      matches = HistoryTeamMatch.where(session_id: HistorySession.where(owner: @owner).select(:id),
                                       external_id: match_id)
      matches.where('home_points IS NOT NULL OR away_points IS NOT NULL').exists? ||
        HistoryPlayerMatch.where(team_match_id: matches.select(:id)).exists?
    end

    def create_snapshot(identity, attributes)
      PredictionSnapshot.transaction(requires_new: true) do
        @owner.prediction_snapshots.create!(identity.merge(attributes))
      end
    rescue ActiveRecord::RecordNotUnique
      @owner.prediction_snapshots.find_by!(identity)
    end
  end
end
