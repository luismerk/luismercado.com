# APA roster integration foundation

**UI update (#45):** Manual roster entry, paste and copy-to-draft controls have been retired. The screen now displays legacy saved teams/rosters read-only, and the existing restricted temporary team-list probe and gated read-only roster preview retain their original scope. The older manual preview flows below describe the historical implementation; protected backend endpoints remain during transition, not exposed by the UI.

Issue #24 provides an application-owned, read-only roster contract while external API access remains under investigation in #17. The manual provider does not authenticate to, scrape, or call APA. The separately gated [temporary connection probe](apa_temporary_connection.md) (#26/#29) successfully returned the owner's team list per the owner's live test. Phase 2.4 (#30) adds selection of an 8-ball team from that transient list and an import preview for operator-provided spreadsheet rows. This is not a live APA roster import; player access and retention remain subject to permission and separate review.

## Current vertical slice

- The Team screen accepts a manual draft roster (team display name and one to eight player names and skill levels).
- `POST /api/roster/preview` is available only on the APA host with the existing authenticated session, CSRF and origin checks. It accepts JSON only; the entire roster request parameter is filtered from standard Rails request logs. The result is private/no-store.
- `Apa::Rosters::ManualProvider#fetch_roster` returns an `Apa::Rosters::Snapshot` after validating and normalizing input.
- The preview is transient and local to the current screen. It never writes to the database or an external service. Leaving the screen clears the draft. Do not enter real player details unless permitted to use them.
- The open 8-ball format uses roster sizes of five to eight; draft previews may contain fewer than five to support assembling a new team. Skill levels 2–7 are accepted, or unknown (JSON null). A preview does not assert the roster's league eligibility. See [APA league organization](https://rules.poolplayers.com/league-structure/league-organization/) and [new players](https://rules.poolplayers.com/general-rules/new-players/).

### Internal request and response (synthetic example)

Request:

```json
{"roster":{"team_name":"Example Team","players":[{"name":"Player A","skill_level":3},{"name":"Player B","skill_level":null}]}}
```

Response:

```json
{"roster":{"source":"manual","format":"8-ball","team_name":"Example Team","players":[{"name":"Player A","skill_level":3},{"name":"Player B","skill_level":null}]},"saved":false}
```

This schema is **not** an APA API response shape. Unknown fields are rejected; there are no external identifiers, credentials, invented statistics, or persistent identities. Validation errors refer to fields or player positions, not their submitted values. Identical display names are allowed because names are not identifiers.

## Roster import preview

On Team, select **Use team** next to an 8-ball team returned by the temporary connection, or type the team name manually. Only the name is copied to the local draft; no external ID or credential is stored. To avoid overwriting players, team selection and import are unavailable when a draft already contains players. Clear the draft explicitly before replacing it.

Paste one to eight rows from a spreadsheet (name in the first column; skill level 2–7 or blank in the second). The tab-separated input is capped at 4096 bytes. There is no header row. Confirm permission to use the data; the server normalizes using the same manual provider and returns an editable preview. No roster is persisted or fetched from APA. The entire `roster` parameter is filtered, and the new endpoint uses the existing authenticated, private/no-store and CSRF-protected boundary.

## Gated external provider

#32 implements a separate administrator-only, disabled-by-default live roster preview, specified in [the temporary connection runbook](apa_temporary_connection.md). The reported mapping is tested with synthetic data only. The manual import path remains available without any credentials or external service.

## Own-team history

See [own-team statistics](apa_own_team_statistics.md) for the owner-scoped, manual durable workflow.

## Next steps

1. Await supported authentication or temporary read-only access (issue #17). Review actual sanitized response shapes, permissions, token expiry, pagination, rate limits and retention.
2. Add an authorized server-side provider implementing the same `fetch_roster` boundary. Map external IDs and field types only after verification; do not assume the internal request is a remote endpoint.
3. Design persisted team, player and membership models with owner/team-level authorization, unique source identifiers, timestamps and manual provenance. A saved manual roster must remain usable without a network connection to APA. Decide which fields are editable and how conflicting manual/synced values are resolved.
4. Add on-demand, idempotent read-only synchronization after both permission and persistent schema are established. Keep source credentials separate from dashboard login; support expiry and revocation, and filter secrets from logs.
5. Prioritize the captain's own team statistics and history. Retrieve any other data, including opponent and division information, live on demand where useful and permitted; never persist opponent data. This is a persistence boundary, not a feature deferral. Add lineup tools incrementally. No production data, database schema, or infrastructure changes are necessary to preview a roster.

## Verification

```sh
RAILS_ENV=test bin/rails test test/services/apa/rosters_test.rb test/integration/apa_rosters_test.rb
npm run lint
RAILS_ENV=production SECRET_KEY_BASE_DUMMY=1 bin/vite build
```

Use synthetic test data and an isolated database. Existing CI covers host and authentication isolation, application tests, Vite build, and deployment packaging.
