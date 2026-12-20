# Historical synchronization reconciliation

Part of #34. This internal read-only service is a step toward an authorized
historical backfill. It does not fetch APA data or expose a new endpoint.

An authorized, future source adapter must explicitly establish team membership,
regular-session scope, retention permission, and map each source session to an
existing owner-local team ID. Do not map teams by display name or assume a
provider's field names or identifiers. Team and individual results must not be
combined. No credentials or raw provider responses belong in this contract.

`Apa::History::Reconciliation.new(owner: user).call(rows: rows)` accepts an
array of up to 500 application-normalized hashes using symbol keys:
`team_id`, `year`, `season` (spring/summer/fall), `session_points`,
`matches_played`, `matches_won`, `matches_tied`, `division_rank`.
Unknown metrics must be nil, not zero. The existing history model's numeric
bounds and count invariants apply. Invalid fields, duplicate sessions, and any
team not owned by the supplied user reject the entire batch.

Each result returns the incoming and stored metrics, unknown and conflicting
fields, and a status:

- `new`: no local result for the explicit team/year/season.
- `unchanged`: identical stored and incoming values, including unknowns.
- `incomplete`: no disagreement between known values, but missing information
  differs. A future importer must not replace known fields with nil.
- `conflict`: at least one non-nil metric disagrees; never silently overwrite.

The comparison performs no writes. It does not create teams, store provider
identifiers or match records, or assert that any input is an official APA
result. A future write path must revalidate authorization and recheck the
comparison transactionally, preserve provenance and manual rows, and handle
concurrent updates and source-specific identity. It must not use this preview
as permission to persist unrelated teams.

Tests: `RAILS_ENV=test bin/rails test test/services/apa/history_reconciliation_test.rb`.
