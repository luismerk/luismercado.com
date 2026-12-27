# Agent instructions

This repository hosts Luis Mercado's personal site and a private APA 8-ball captain dashboard. Work on the smallest change that solves the issue and preserve both sites. These instructions apply repository-wide; follow any more specific instructions in a subdirectory.

## Architecture and conventions

- One Rails 8.1 application (Ruby 3.4), with React 19, React Router 7 and Vite. Use `.ruby-version`, `Gemfile.lock`, `package-lock.json` and the GitHub Actions workflows for exact versions; CI and deployment builds use Node 24.
- Keep the personal site and APA application isolated by the exact request host in `config/routes.rb`. Local hosts are `localhost` and `apa.localhost`; production APA host is `apa.luismercado.com`. Use `APA_HOST` for overrides. Never let an APA request fall through to the public SPA or let a missing API endpoint return HTML.
- Put APA controllers, models, services and views in their existing `Apa` namespace/directories. APA has its own layout (`app/views/layouts/apa.html.erb`), React entry point (`app/javascript/entrypoints/apa.tsx`) and UI (`app/javascript/apa/`). Keep the public site's entry point, navigation and styles intact.
- Follow existing Rails/React conventions, favor small focused services and explicit responsibilities, and keep business rules server-side. Prefer the existing stack to new dependencies or paid infrastructure. Build mobile-first, accessible APA views with useful empty/error/loading states.
- PostgreSQL is the database; use Active Record, database constraints and migrations for durable invariants. Do not edit deployed migrations or hand-edit the generated schema. Keep app-wide administrator privileges separate from future team-level captain roles.

## TypeScript policy

All tracked first-party JavaScript-family source must use TypeScript. Run `npm run check:typescript`, `npm run typecheck` and `npm run lint`. Do not introduce JS/JSX/MJS/CJS files or weaken strict checks. Ruby, shell, YAML and JSON retain their native formats.

## Development and verification

Use the setup in [README.md](README.md). Install PostgreSQL and the pinned Ruby/Bundler and compatible Node version before running:

```sh
bundle install
npm ci
bin/rails db:prepare
bin/rails apa:create_user  # interactive, only when a local account is needed
npm run dev
```

Open `http://localhost:3000` and `http://apa.localhost:3000`. The Vite development server is started by `bin/dev`.

Run relevant focused Minitest tests during development, then the appropriate checks below using an isolated test database:

```sh
RAILS_ENV=test bin/rails db:prepare
RAILS_ENV=test bin/vite build
bin/rails test
bin/rails zeitwerk:check
npm run lint
RAILS_ENV=production SECRET_KEY_BASE_DUMMY=1 bin/vite build
```

- `DEV_DATABASE_URL` and `TEST_DATABASE_URL` are separate from production `DATABASE_URL`; never test against production data. Do not use the dummy Rails secret to serve production traffic.
- [Application CI](.github/workflows/ci.yml) exercises PostgreSQL migrations, Rails tests, lint, Vite builds, NGINX throttling and Puma listeners. [Runtime CI](.github/workflows/runtime-ci.yml) additionally verifies packaging and public routes. Use `bash bin/package-deploy` when changing deployment packaging and `bash script/test_apa_nginx_limit.sh` when changing proxy rate limiting (requires NGINX).
- Add regression tests for behavioral changes, particularly auth, host isolation, permission checks, request formats and migrations. Keep test data synthetic. State clearly which checks ran and which did not.

## League data source of truth

- Official APA data (teams, membership, rosters, skill levels, schedules, match results, standings and player/team history) must come from the verified authorized APA integration, not manual input screens. Do not add new manual league-data entry features. The Team screen reads only owner-scoped, API-derived synchronized snapshots from PostgreSQL. APA is still the source of truth. No live provider requests on page navigation, no fallback to manual data. Existing legacy observations remain readable in historical views, clearly labeled, and must not be silently overwritten or relabeled as synced. Remove legacy write paths in a separate reviewed change once supported ingestion is available. Captain-specific availability, notes and lineup decisions may be entered in the app. Persist only relevant tracked-team/player history where permitted; unrelated data remains transient.

## Security and APA integration

- For APA league-data endpoints, enforce shared request throttling at NGINX rather than duplicating it in Rails controllers. Preserve upstream rate-limit handling and do not retry or bypass provider limits. Authentication and invitation abuse controls remain separate.

- APA is invite-only. Administrator-issued practice-only invitations grant access only to Practice and the account’s own practice API data; captain actions are denied by default. Preserve server-side authorization, expiring/revocable database-backed sessions, host-only secure cookies, CSRF and Origin checks, shared POST throttling and private/no-store responses. Never disable these to fix a browser or proxy bug. Test public and private hosts.
- Never commit secrets, real user/player data, production connection strings, invitation tokens, session cookies or API credentials. Do not expose these in logs, PRs or test fixtures. Keep deployment secrets in existing protected configuration.
- Invitation links use fragment tokens, stored only as digests, with single-use expiry. Preserve the same-origin referrer policy on activation and cross-origin referrer protection; see PR #16 for the iOS CSRF regression.
- Manual synchronization (#81) supersedes the browser-token workflow for the Team screen: accept a fresh explicitly submitted token only for that synchronous request, never persist it, retrieve only the authenticated viewer's own 8-ball list and display-name/skill-level rosters by default. #83 adds an explicitly selected experimental roster match-count query (matchesPlayed/matchesWon) for those same teams only, with separate timestamped observations; no stable member identifiers, unrelated teams, or career lookups. The operator must confirm authorized scope and retention before selecting it. Continue to validate the full batch before publishing an owner-scoped snapshot, retain prior API-derived teams with last-seen metadata but do not represent missing teams as current. Flag APA_MANUAL_SYNC_ENABLED defaults off until the owner confirms permitted retention and rollout; the existing roster flag is also required. No stable member identifiers or statistics are inferred from names. With manual sync enabled, old live endpoints are disabled. Legacy endpoints below remain for the transition only, not the Team UI.
- APA integration is read-only and remains in discovery ([#17](https://github.com/luismerk/luismercado.com/issues/17)). Do not assume public documentation or an unofficial client grants authorization. Confirm access, permitted scope, token lifecycle, limits and retention before authenticated integration testing. No scraping or APA password storage. No copied browser session tokens except the owner-approved, administrator-only temporary own-team connection probe (#26): one fixed read-only viewer query per manually confirmed team-list request or user-initiated Team page visit/reload after a successful confirmed test; the owner-approved temporary token may be retained in a Rails-encrypted, HttpOnly, host-only cookie bound to the active dashboard login session to survive reloads; initial test explicitly confirmed; roster lookups allowed on user navigation to Team and team selection after that confirmation, clear on rejection, expiry, disconnect or logout, no JavaScript-accessible browser credential storage, database retention or configured credential replacement. A tab-session preference may store only the last selected team ID, validated against the current live list. No background or periodic refresh, scheduled jobs, player data, client impersonation, or wider access. #32 adds a separate disabled-by-default roster preview implementation for synthetic verification only until permitted live scope and rollout are confirmed: recheck the current viewer's own 8-ball team membership before a second fixed request for only that team's display names and skill levels; do not enable the flag prematurely, request member identifiers, persist results outside the separately gated #81 manual synchronization, or broaden the team-list exception. Treat this as experimental, not APA permission; use only data the operator is authorized to access. Disable/remove the exception when supported credentials are available. Keep APA authentication separate from dashboard login; design for minimal data and a manual fallback. Do not hard-code external data models before validating response contracts.

- The opt-in configured APA connection is for a verified supported server-side API credential only. Bind it to one explicitly configured dashboard administrator; use AWS secret references, never a copied browser/session token, and keep both configured access and roster access disabled until supported scope and response contracts are validated. Do not expose credentials to the client or allow caller-selected queries. See [configured connection](docs/apa_configured_connection.md).

## Git and deployment workflow

1. Confirm the issue and scope; check for existing work and branch from current `main`. Keep unrelated runtime, infrastructure and feature work separate.
2. Use a focused branch and descriptive commits, with tests that cover changed behavior. Open a draft PR linking the issue (`Closes #N`), describe changes, verification, risks and any rollout requirements.
3. Check both CI workflows and mergeability; sync with main when needed and rerun CI. Mark ready for review only once the change is ready. Do not merge without the owner's approval.
4. Main pushes trigger [production deployment](.github/workflows/deploy.yml), except changes limited to `docs/**`, `README.md`, and `AGENTS.md`. Manual deployment is available from `main` via workflow dispatch. See [deployment memory runbook](docs/deployment_memory.md). Before merging, confirm any migration, platform or environment prerequisites.
5. After an authorized deployment, verify GitHub Actions, EB Ready/Green with the expected `github-<sha>` version, the public homepage and deep links, APA authentication and affected flows. Report failures or unverified checks rather than assuming success.

Production currently uses Elastic Beanstalk (Ruby on AL2023), NGINX/Puma, CloudFront/HTTPS, Route 53, Neon PostgreSQL and SES. Preserve the current single-instance, low-cost topology unless a change is explicitly agreed. Do not change AWS/Neon settings, DNS, IAM, secrets or production data without approval. CloudFront must not cache personalized APA responses and must forward the necessary host, cookie, origin and request information.

Production migrations run on deployment through the leader-only command in `.ebextensions/03_apa_migrations.config` and `script/apa_deploy.sh`. Keep `RAILS_SKIP_MIGRATIONS=true` for the managed platform's own migration step, use the direct TLS Neon endpoint derived by `script/apa_direct_database_url.rb`, and don't run redundant manual production migrations by default. Prefer backward-compatible schema changes; a failed app deployment does not automatically revert schema changes. The same script attempts the SES administrator invitation after migrating; expected mail delivery errors are non-blocking, database/unexpected errors are not. Never create or elevate an administrator without explicit authorization.

## References

- [README](README.md) — setup and project overview.
- [APA foundation](docs/apa_foundation.md) — routing, database and Phase 1 design.
- [APA invitations](docs/apa-invitations.md) — production migration/bootstrap and recovery.
- [Architecture overview](docs/architecture_deployment_overview.md) — Rails/Vite integration.
- [Runtime upgrade runbook](docs/ruby_rails_upgrade.md) — historical coordinated upgrade guidance.
- [API discovery issue #17](https://github.com/luismerk/luismercado.com/issues/17) — integration research and authorization status.

Some runbooks describe historical rollout steps. For current behavior, prefer the checked-in workflows, deployment scripts and application code; verify live infrastructure before changing it. Update documentation alongside relevant changes rather than duplicating volatile details here.
