module Apa
  class PlayerProfilesController < BaseController
    def index
      players = HistoryPlayer.where(owner: current_user).order(:name, :id).to_a
      memberships = HistoryMembership.where(player_id: players.map(&:id)).includes(team: :session).to_a
      by_player = memberships.group_by(&:player_id)
      by_membership = memberships.index_by(&:id)
      stats = Hash.new { |hash, id| hash[id] = { played: 0, wins: 0, points: 0, skill_level: nil } }
      matches = HistoryPlayerMatch.where(team_match_id: HistoryTeamMatch.where(session_id: HistorySession.where(owner: current_user).select(:id)).select(:id))
                                  .includes(:team_match).to_a.sort_by do |row|
        [row.team_match.starts_at || Time.at(0), row.id]
      end
      matches.each do |row|
        %w[home away].each do |side|
          membership = by_membership[row.public_send("#{side}_membership_id")]
          next unless membership

          entry = stats[membership.player_id]
          entry[:played] += 1
          entry[:wins] += 1 if row.winner_side == side
          entry[:points] += row.public_send("#{side}_points")
          level = row.public_send("#{side}_skill_level")
          entry[:skill_level] = level if entry[:skill_level].nil? || (2..7).cover?(level)
        end
      end
      teams = synchronized_teams
      skill_levels = CurrentPlayerSkillLevels.new(teams: teams)
      own_team_ids = teams.filter_map { |team| team['external_id'].to_s.presence }
      render json: { own_team_ids: own_team_ids, players: players.map do |player|
        { name: player.name, alias_external_id: player.alias_external_id,
          memberships: Array(by_player[player.id]).map do |membership|
            { team_name: membership.team.name, team_external_id: membership.team.external_id,
              session_name: membership.team.session.name, session_external_id: membership.team.session.external_id, session_year: membership.team.session.year }
          end }.merge(stats[player.id]).merge(skill_levels.resolve(player.alias_external_id, historical_level: stats[player.id][:skill_level]))
      end }
    end

    def show
      player = HistoryPlayer.find_by(owner: current_user, alias_external_id: params[:alias_id])
      return render json: { error: 'No imported player profile yet.' }, status: :not_found unless player

      memberships = HistoryMembership.where(player: player).includes(team: :session)
      evidence = HistoryEvidence.new(owner: current_user).call(teams: [{ 'players' => [{ 'alias_external_id' => player.alias_external_id }] }])
      scores = evidence.values.flat_map do |entry|
        entry[:scores]
      end.select { |score| score[:alias_external_id] == player.alias_external_id }
      scores = scores.sort_by { |score| score[:starts_at] || Time.at(0) }.reverse
      skill_level = CurrentPlayerSkillLevels.new(teams: synchronized_teams).resolve(player.alias_external_id, historical_level: (scores.find do |score|
        (2..7).cover?(score[:skill_level])
      end || scores.first)&.fetch(:skill_level))
      render json: { name: player.name, alias_external_id: player.alias_external_id,
                     memberships: memberships.map do |membership|
                       { team_name: membership.team.name, team_external_id: membership.team.external_id,
                         session_name: membership.team.session.name, session_external_id: membership.team.session.external_id, session_year: membership.team.session.year }
                     end,
                     scores: scores }.merge(skill_level)
    end

    private

    def synchronized_teams
      Array(LeagueSnapshot.find_by(owner: current_user)&.teams)
    end
  end
end
