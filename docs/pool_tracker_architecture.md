# Dedicated Pool Tracker architecture (proposal)

Related: #102–#106, #87–#100. Proposed hostname: pool.luismercado.com, local pool.localhost. Owner approval required before infrastructure changes.

## Current implementation
The APA host is constrained in config/routes.rb; the public catch-all currently matches every non-APA host. APA uses its own layout and React entrypoint. Practice API routes are currently under the Apa namespace. Existing practice matches and games are owner-scoped and must remain the canonical manually tracked data.

## Target
Keep one Rails application, PostgreSQL database, repository and deployment. Introduce an exact Pool host constraint (POOL_HOST override), explicitly exclude it from public fallback, and expose only tracker routes on that host. Unknown API paths must return errors rather than HTML. Reuse practice domain models, scoring and authorization services; do not duplicate records or allow official APA writes. Separate layout, React entrypoint and navigation. Share presentation components where practical, not captain-only UI.

## Access
Reuse existing identities only after reviewing session and invitation implementations (#103). Keep host-only secure cookies and independent login sessions; never widen cookie domain. Enforce tracker access server-side, preserve owner scope and practice-only permissions, CSRF, Origin checks, private/no-store and rate limits. Do not expose captain endpoints on Pool host. Existing invitations must remain usable through a documented transition.

## Navigation
Overview, Play, History, Analytics, Players, Settings (#104–105). Preserve saved live matches when navigating. Use existing practice data and classification (#100); coordinate analytics #87–97 rather than duplicating calculations. Keep APA official data separate.

## Staged delivery
1. Review auth, host routing, proxy and deployment configuration; establish tests for all hosts.
2. Add isolated Pool shell and tracker routes behind a disabled-by-default rollout flag; no production DNS changes.
3. Implement access and navigation; verify existing scoring, ownership, invitations and historical editing.
4. Obtain owner approval for hostname, DNS, certificate coverage, CloudFront host forwarding/cache behavior, EB and Rails host authorization configuration. Verify migration prerequisites if any; no new database required.
5. Deploy and verify EB Ready/Green expected version, public and APA flows, Pool login, scoring and history. Only then add links and transition old Practice UI (#106). Preserve old routes until verified.

## Rollback
Disable new host rollout and retain old APA Practice UI/API. No copying or destructive migration of match records. Infrastructure rollback requires owner approval. Do not redirect users into a host that has not been verified.

## Verification gates
Test exact host routing, unknown API paths, unauthorized and cross-account access, host-only sessions, invitation flow, public deep links, existing APA captain flows, practice-only access, scoring and refresh. Both CI workflows must pass before merge. Live verification is separate from CI.

Open decisions: final hostname, account/login experience, invitation transition and whether old APA Practice remains a shortcut. This document is a proposal, not implementation or approval.
