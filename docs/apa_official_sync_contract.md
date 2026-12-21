# APA synchronization contract (part of #34; access discovery #17)

The dashboard's existing `/api/teams`, statistics and history paths display
legacy records. A successful production temporary connection only establishes
viewer team-list retrieval, not roster, current player stats or historical
access. No source-of-truth import is connected. The separate temporary roster
preview remains disabled by default. Nothing in this contract expands either
probe, stores external IDs or credentials, or introduces manual league entry.

## Implemented internal boundary

`Apa::Integration::OwnTeamBatch` validates normalized regular-session 8-ball
records before a future authorized importer receives them. Its Ruby symbol
keys are an application design, **not** APA's response schema, names or ID
formats. The future adapter must supply a separately verified membership scope
for the current viewer, using stable source-specific opaque keys where verified
and permitted. No team or player is identified by display name.

- `membership_scope`: list of `[team_key, session_key]` pairs independently
  verified by the provider; never constructed from the input being imported.
- `sessions`: `team_key`, `session_key`, `name`, `year`, `season`, `role`
  (captain/member or nil), `players`, `result`. `players` contains `player_key`,
  `name`, `skill_level`, `matches_played`, `matches_won`; `result` contains
  `session_points`, `matches_played`, `matches_won`, `matches_tied`, `division_rank`.
- `player_history`: `player_key`, `period_key`, `year`, `season`, `skill_level`,
  `matches_played`, `matches_won`. Prior-to-membership periods are allowed for
  relevant players (identified by a verified own-team roster); no unrelated
  team, opponent or contact details are needed in this history projection.

All keys must be present; absent metrics are nil rather than guessed zero.
Win rates and loss counts are derived only from known compatible counts;
unknown team ties make team losses unknown. The contract does **not** aggregate
across overlapping periods or teams. Same-name teams/players remain separate
by key, while the same player key across teams links that player's history.
Duplicate keys and mixed out-of-scope data reject the batch. Bounded batches
are not a claim about provider pagination or coverage; an empty roster or batch
is not an authoritative deletion. Non-regular sessions, career-only aggregates,
additional individual metrics and match-level details need verified contracts
before extending this shape. Never use this class to decide access permissions.

Synthetic tests cover captain/member teams, prior sessions, shared player
identity, duplicate names, unknown/zero, derived metrics, out-of-scope records,
repeated inputs and rejection of unrelated fields. There are no public routes,
network calls, database writes, or migrations in this change.

## Next implementation gates

| Capability | Evidence / remaining work |
|---|---|
| Own teams | Temporary list verified by owner; determine historical coverage, stable identities, role and paging with supported access. |
| Rosters | Existing separately gated preview is synthetic-only; validate approved roster scope and stable player identity before importing. |
| Historical team results | Existing legacy reconciliation handles known and unknown fields; confirm season identity and authorized retention before writes. |
| Individual performance | Confirm session/lifetime/match contracts, current vs historical skills, counts and whether pre-membership results are available. |
| Opponents, division standings, schedules | Verify supported live lookup and limits; transient response, no unrelated team storage. |

After verification, add a server-side adapter with supported authentication and
explicit viewer binding; then an additive owner-scoped identity/membership/result
schema (source keys unique per owner and source, not name), transactional
idempotent upserts, and provenance separate from legacy observations. Incomplete
pages must not remove existing rows. Keep source credentials out of the current
browser-token probe and logs. Read paths should expose source and as-of time,
unknown/partial coverage, select teams and sessions, and link player history.
Opponent/standings lookup must have no durable write path. Current roster and
statistics screen should be tested end to end with authorized live data before
claiming completion; synthetic CI alone cannot establish live connectivity.

## Verification and access

Run `RAILS_ENV=test bin/rails test test/services/apa/own_team_batch_test.rb`.
The normal Member Services UI can be used to establish what account-visible
fields exist; it is not itself an API access/retention grant. APA's public
[Web API landing page](https://api.poolplayers.com/) does not publish supported
member-facing authentication or third-party access instructions. APA's
[terms](https://poolplayers.com/legal/apa-terms-of-use-agreement/) discuss use
and collection of member information. The existing API discovery issue records
scope and technical questions; the [support request form](https://poolplayers.com/general-information-request-form/)
is the official route for clarification. Keep the live connection flags and
production settings unchanged until the supported integration is validated.
