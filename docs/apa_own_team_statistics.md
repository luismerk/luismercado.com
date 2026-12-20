# Own-team statistics (issue #34)

The first durable slice is app-owned and manual. An authenticated user can save their own authorized 8-ball roster from the manual preview, then use Stats to record cumulative session totals dated by observation. No APA network call or external identifier is required. The temporary live roster adapter remains disabled by default and does not save data. Do not transfer APA-derived data into durable storage unless authorized for retention.

## Schema

- `apa_teams`: owner-scoped app ID and team name; unique per owner.
- `apa_team_players`: team-local player IDs, display name and initial skill level. Namesakes are allowed; names are not identities.
- `apa_team_stat_snapshots`: team, user-selected session label, observation date and optional cumulative team session points. One observation per team/session/date.
- `apa_player_stat_snapshots`: snapshot + team-local player ID, observed skill level, cumulative matches played and won (both unknown or both provided). Service enforces exact roster membership; database checks bounds and uniqueness. Calculated win rate is not stored; no rate is invented for unknown or zero matches.

A snapshot is a dated observation, not an individual match result. History is append-only in this initial interface; roster edits and observation correction are future features. The latest 100 observations are returned newest first, without combining cumulative values across dates or sessions. Known-player totals are labeled as such, never represented as team match wins. No external team/member IDs, opponents, contact data or credentials are stored.

## API and isolation

- `GET /api/teams` lists only the authenticated user's teams.
- `POST /api/teams` accepts a confirmed manual roster using the existing normalized contract.
- `GET /api/teams/:team_id/statistics` returns that owner's dated observations.
- `POST /api/teams/:team_id/statistics` accepts confirmed JSON statistics for the complete saved local roster. Atomic save; other users' teams return 404.
- Responses private/no-store. JSON mutations preserve existing CSRF/Origin checks. Roster and statistics request parameters are filtered. No changes to the public host.

## Data strategy

Persist the own-team history required by captain workflows; use live, on-demand API requests for data that does not need historical retention, including other teams, opponent rosters/stats and current division standings, when permitted. This is a persistence boundary, not a feature deferral. Keep APA-reported and manual observations explicitly distinguished. Future live own-team stats integration requires verified response contracts and permitted access/retention; no live calls are made by this slice.

Additive migration runs via the existing Elastic Beanstalk deployment migration mechanism after owner-approved merge. Test against isolated PostgreSQL only. No new AWS or Neon services/settings.
