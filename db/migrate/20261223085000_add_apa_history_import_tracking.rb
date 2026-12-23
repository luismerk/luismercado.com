class AddApaHistoryImportTracking < ActiveRecord::Migration[8.1]
  def up
    add_column :apa_history_teams, :membership_discovered_at, :datetime
    add_column :apa_history_team_matches, :scores_attempted_at, :datetime
    add_column :apa_history_team_matches, :scores_failure, :string
    # Recover discovery provenance from completed alias/session checkpoints.
    execute <<~SQL
      UPDATE apa_history_teams t
      SET membership_discovered_at = c.discovered_at
      FROM apa_history_memberships m, apa_history_players p,
           apa_history_sessions s, apa_history_discovery_checkpoints c
      WHERE m.team_id = t.id AND m.player_id = p.id AND s.id = t.session_id
        AND c.owner_id = t.owner_id AND p.owner_id = t.owner_id
        AND c.alias_external_id = p.alias_external_id
        AND c.completed_session_ids ? s.external_id
    SQL
  end

  def down
    remove_column :apa_history_team_matches, :scores_failure
    remove_column :apa_history_team_matches, :scores_attempted_at
    remove_column :apa_history_teams, :membership_discovered_at
  end
end
