module Apa
  class HistoryTeamProfilesController < BaseController
    def index
      teams = HistoryTeam.where(owner: current_user).includes(:session).order(:name, :id)
      verified_ids = HistorySyncScope.new(owner: current_user).owned_team_ids.pluck(:id).to_set
      connected = Array(LeagueSnapshot.find_by(owner: current_user)&.teams)
      connected_ids = connected.flat_map do |team|
        [team['external_id'], *Array(team.dig('schedule', 'matches')).flat_map do |match|
          [match.dig('home', 'external_id'), match.dig('away', 'external_id')]
        end]
      end.compact.map(&:to_s).to_set
      session_ids = teams.map(&:session_id).uniq
      dated_matches = HistoryTeamMatch.where(session_id: session_ids).where.not(starts_at: nil)
      last_dates = dated_matches.group(:session_id).maximum(:starts_at)
      active_team_ids = connected.select do |team|
        next false unless team['in_latest_sync']

        fixtures = Array(team.dig('schedule', 'matches'))
        fixtures.empty? || fixtures.any? { |match| match['status'] != 'COMPLETED' && match['scored'] != true }
      end.map { |team| team['external_id'].to_s }.to_set
      active_session_ids = teams.select do |team|
        active_team_ids.include?(team.external_id.to_s)
      end.map(&:session_id).to_set
      render json: { teams: teams.map do |team|
        identity(team).merge(
          session_completed: last_dates[team.session_id].present? && last_dates[team.session_id] < Time.current && !active_session_ids.include?(team.session_id), in_my_divisions: verified_ids.include?(team.id) || connected_ids.include?(team.external_id.to_s)
        )
      end }
    end

    def show
      team = HistoryTeam.where(owner: current_user).includes(:session).find_by(external_id: params[:team_id])
      return render json: { error: 'No imported team profile yet.' }, status: :not_found unless team

      matches = HistoryTeamMatch.where(session_id: team.session_id).where(home_team_id: team.id)
                                .or(HistoryTeamMatch.where(session_id: team.session_id, away_team_id: team.id))
                                .includes(:home_team, :away_team).order(:starts_at, :id).to_a
      memberships = HistoryMembership.where(team: team).includes(:player).to_a
      by_membership = memberships.index_by(&:id)
      stats = Hash.new { |hash, id| hash[id] = { played: 0, wins: 0, points: 0 } }
      individual = HistoryPlayerMatch.where(team_match_id: matches.map(&:id)).includes(home_membership: :player,
                                                                                       away_membership: :player).to_a
      individual.each do |row|
        %w[home away].each do |side|
          membership = by_membership[row.public_send("#{side}_membership_id")]
          next unless membership

          entry = stats[membership.player_id]
          entry[:played] += 1
          entry[:wins] += 1 if row.winner_side == side
          entry[:points] += row.public_send("#{side}_points")
        end
      end
      render json: identity(team).merge(
        players: memberships.map(&:player).uniq.map { |player|
          { name: player.name, alias_external_id: player.alias_external_id }.merge(stats[player.id])
        },
        individual_results: individual.group_by(&:team_match_id).transform_keys { |id|
          matches.find { |match|
            match.id == id
          }.external_id
        }.transform_values { |rows|
          rows.map { |row|
            side = row.home_membership.team_id == team.id ? 'home' : 'away'
            other = side == 'home' ? 'away' : 'home'
            player = row.public_send("#{side}_membership").player
            opponent = row.public_send("#{other}_membership").player
            { match_position: row.position, player_name: player.name, alias_external_id: player.alias_external_id,
              opponent_name: opponent.name, opponent_alias_external_id: opponent.alias_external_id, skill_level: row.public_send("#{side}_skill_level"), opponent_skill_level: row.public_send("#{other}_skill_level"), points: row.public_send("#{side}_points"), opponent_points: row.public_send("#{other}_points"), racks_won: row.public_send("#{side}_racks"), opponent_racks_won: row.public_send("#{other}_racks"), won: row.winner_side == side }
          }
        },
        matches: matches.map { |match|
          home = match.home_team_id == team.id
          opponent = home ? match.away_team : match.home_team
          { external_id: match.external_id, starts_at: match.starts_at, week: match.week,
            opponent_name: opponent.name, opponent_external_id: opponent.external_id,
            points: home ? match.home_points : match.away_points, opponent_points: home ? match.away_points : match.home_points,
            home: home, individual_scores_imported: match.scores_imported_at.present? }
        }
      )
    end

    private

    def identity(team)
      { name: team.name, external_id: team.external_id, session_name: team.session.name,
        session_external_id: team.session.external_id, session_year: team.session.year, schedule_imported: team.schedule_imported_at.present? }
    end
  end
end
