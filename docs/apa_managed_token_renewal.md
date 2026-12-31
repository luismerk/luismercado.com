# Managed APA token renewal (Phase 1)

Phase 1 of #493 / #496 is optional, owner-bound and on demand. No scheduled
work, live page-load queries, infrastructure changes or new database tables.
The existing manual synchronization and historical recovery pipelines remain
the source of writes to the owner-scoped Neon snapshots.

## Configuration (not enabled by this change)

After verifying the provider permits this authentication and data access, use
a newly issued refresh credential (never the previously shared credential).
Provision an SSM SecureString using the existing Elastic Beanstalk environment
secrets namespace, and reference it as `APA_REFRESH_TOKEN`. Do not put the
credential in source, GitHub, browser storage, logs, a plaintext EB property,
or CLI arguments/history. Reuse the existing secret-reference permissions
pattern; review least-privilege access to the new secret before provisioning.

- `APA_REFRESH_ENABLED=true` — explicitly enable the renewal feature.
- `APA_API_OWNER_EMAIL` — exact dashboard administrator email bound to this
  APA account. Verify the provider account belongs to this owner.
- `APA_REFRESH_TOKEN` — injected server-only secret from SSM.
- Existing manual-sync/roster feature flags must also be enabled.

No AWS changes are required to run tests. Without these settings the feature
is unavailable; the manual token form works as before.

## Behavior and scope

An authorized owner can use automatic APA authorization in Sync APA data,
Sync history and recovery dialogs. Clear the checkbox to supply a temporary
token explicitly (no automatic fallback to another identity). The browser
only sends `managed_authorization: true` and existing options; the server
never returns the access or refresh credential. Snapshot reads are local.

The fixed GraphQL mutation is sent to the existing TLS-verified endpoint
without Authorization or cookies. It requests only accessToken and typename.
The returned authorization value is sent unchanged as in the existing transport
(validate the provider's exact header format during approved live testing).
The access credential is cached only in Puma worker memory; JWT exp is an
unverified timing hint, with a 60-second renewal margin. Without exp, the
cache lasts 15 minutes. One mutex per worker coalesces concurrent refreshes
and concurrent rejections; a failed refresh or repeated rejection cools down
for 60 seconds. Authentication rejection (HTTP 401, GraphQL UNAUTHENTICATED
or TOKEN_EXPIRED) retries the original read once. Forbidden and throttled
data requests are not retried. No provider messages or credentials are
logged or exposed.

The current single-worker topology needs no distributed coordination.
Before raising WEB_CONCURRENCY or enabling multi-instance scheduling, add
cross-process coordination if provider refresh-token rotation or request
limits require it. The observed mutation returns no replacement refresh
token; the reusable-token assumption and provider-side lifetime still need
authorized verification. Disabling the flag and restarting the application
restores manual-only operation; revoke the provider credential if needed.

## Verification

Synthetic transport tests cover request shape, expiry, cache, concurrent
renewal, bounded authentication retry, rate limits, malformed responses,
owner gating, credential redaction and manual fallback. No production APA
calls are made by tests. Before Phase 2, verify actual renewal and manual
sync on the authorized owner account and confirm rate limits and policies.
