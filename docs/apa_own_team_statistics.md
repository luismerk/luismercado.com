# Own-team statistics (issue #34)

**Current UI (issue #45):** Team, Stats and History display existing saved records read-only. The historical manual-entry workflow described below is retired from the UI; legacy authenticated backend endpoints remain during transition and are not called by these screens. The limited live team-list probe and separately gated read-only roster preview are unchanged in access scope. Automatic official APA synchronization is not implemented and unavailable data is not replaced with guesses or manual-entry forms.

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

## Team session history

The History view records team-level results for all teams the owner belonged to, whether captain or member. Select an existing saved team or create a history-only past team. For active teams save the roster first; adding a roster to a history-only record is not yet implemented. Session year and spring/summer/fall are unique per local team; repeated team names need future identity disambiguation.

The additive `apa_team_session_results` table records year, season, optional points, team matches played/won/tied and division finishing rank. Losses and win rate are derived only when the necessary counts are known. One manual record per team/year/season; corrections and automated historical imports require follow-up. History is owner-scoped, private/no-store, filtered in logs and protected by CSRF. Existing player observations are unaffected; no data is populated automatically. Only use authorized data from Member Services. No opponent data, credentials or external IDs are stored.

`GET /api/team-history` returns the owner's teams and recorded seasonal results. `POST /api/team-history` records a confirmed result or atomically creates a past team and result.
