# Manual APA synchronization (#81)

The official API is the source of truth; PostgreSQL serves the Team view without an upstream credential. By default this stores only the validated own 8-ball team IDs/names and roster display names/skill levels from the existing queries. #83 adds an optional, experimental match-count observation on those same team rosters. It does not establish API provider approval or add member IDs, career statistics or verified session identifiers.

## Rollout

Run the additive migration through the normal deploy. Once retention scope and production rollout are confirmed, explicitly set APA_MANUAL_SYNC_ENABLED=true alongside APA_TEMPORARY_CONNECTION_ENABLED=true and APA_TEMPORARY_ROSTER_ENABLED=true. The new sync defaults off; the Team screen reads existing synchronized data without tokens even when sync is disabled. On the first deploy it will be empty until a successful authorized sync. Do not deploy without planning this transition. Practice and historical screens are unchanged.

An administrator opens Team > Sync APA data and submits a fresh authorization value. The POST is same-origin, JSON, CSRF protected and scoped to the signed-in administrator; no query parameters, caller-selected APA IDs or queries are accepted. The token is never persisted, and the prior experimental cookie is cleared. The service retrieves the viewer's own 8-ball teams once and each verified roster, respecting existing upstream errors and limits, without retries or background jobs. A 40-second total provider budget bounds the synchronous request. All results must be validated before writing. A failed or superseded sync does not replace the prior snapshot.

One row per dashboard owner contains the normalized team collection keyed by APA external ID; previous teams absent from the latest successful sync are retained with last-seen timestamps and marked as not returned. Same-name teams remain distinct. The current roster replaces the previous roster only on a successful complete batch; individual historical roster versions, career statistics and member identity are deferred until stable identifiers and permitted scope are established. Unknown skill levels remain unknown. No legacy team records are matched by name or modified.

The Team view reads GET /api/league-snapshot (only the current owner's data) and submits POST /api/league-snapshot on explicit sync. Opening/reloading/navigating never performs upstream API calls. When manual sync is enabled, the old configured and temporary live query endpoints are disabled. No changes to AWS/Neon are made by the PR.

## Player statistics (#83)

On Teams > Sync APA data, select **Include player match statistics (experimental)** only if authorized to retrieve and retain those fields. The fixed own-team roster query adds `matchesPlayed` and `matchesWon` based on a [community implementation](https://github.com/rgomezjnr/apacap/blob/main/src/services/apa-client.ts); the fields have not been verified against a live response by this change. No additional team or member identifiers are requested. The existing roster-only sync works unchanged when the option is not selected.

The Stats page reads the same owner-scoped PostgreSQL snapshot, shows the match counts associated with the selected team's roster, and derives losses and win rates. These are team-roster counts, not lifetime totals. Unknown counts remain unknown; zero matches has no win rate. Missing fields or inconsistent counts fail the whole sync without replacing existing data. A valid observation is stored separately with its own sync timestamp; a later roster-only sync preserves that earlier observation and its date. The UI labels older observations rather than matching players by name. Legacy data remains in historical views, not the new Stats view.

No database migration, environment changes, new credentials or automatic APA requests are required.

## Tests

Synthetic transport only. Check unauthorized/member access, disabled feature, data isolation, no upstream on read, repeat sync, prior data preservation after errors, and no credentials in stored records or responses. CI runs migrations and checks schema consistency. Verify production only after rollout approval.
