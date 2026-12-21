# Manual APA synchronization (#81)

The official API is the source of truth; PostgreSQL serves the Team view without an upstream credential. This phase stores only the validated own 8-ball team IDs/names and roster display names/skill levels from the existing queries. It does not establish API provider approval or add member IDs, historical statistics or verified session identifiers.

## Rollout

Run the additive migration through the normal deploy. Once retention scope and production rollout are confirmed, explicitly set APA_MANUAL_SYNC_ENABLED=true alongside APA_TEMPORARY_CONNECTION_ENABLED=true and APA_TEMPORARY_ROSTER_ENABLED=true. The new sync defaults off; the Team screen reads existing synchronized data without tokens even when sync is disabled. On the first deploy it will be empty until a successful authorized sync. Do not deploy without planning this transition. Practice and historical screens are unchanged.

An administrator opens Team > Sync APA data and submits a fresh authorization value. The POST is same-origin, JSON, CSRF protected and scoped to the signed-in administrator; no query parameters, caller-selected APA IDs or queries are accepted. The token is never persisted, and the prior experimental cookie is cleared. The service retrieves the viewer's own 8-ball teams once and each verified roster, respecting existing upstream errors and limits, without retries or background jobs. A 40-second total provider budget bounds the synchronous request. All results must be validated before writing. A failed or superseded sync does not replace the prior snapshot.

One row per dashboard owner contains the normalized team collection keyed by APA external ID; previous teams absent from the latest successful sync are retained with last-seen timestamps and marked as not returned. Same-name teams remain distinct. The current roster replaces the previous roster only on a successful complete batch; individual historical roster versions and member identity/statistics are deferred until stable identifiers and permitted scope are established. Unknown skill levels remain unknown. No legacy team records are matched by name or modified.

The Team view reads GET /api/league-snapshot (only the current owner's data) and submits POST /api/league-snapshot on explicit sync. Opening/reloading/navigating never performs upstream API calls. When manual sync is enabled, the old configured and temporary live query endpoints are disabled. No changes to AWS/Neon are made by the PR.

## Tests

Synthetic transport only. Check unauthorized/member access, disabled feature, data isolation, no upstream on read, repeat sync, prior data preservation after errors, and no credentials in stored records or responses. CI runs migrations and checks schema consistency. Verify production only after rollout approval.
