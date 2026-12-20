# From personal website to APA captain dashboard

**Milestone: December 19, 2026 (US Eastern time)**

This is a historical account of the first production milestone: why the project was started, the sequence of decisions and fixes, and what we learned along the way. It is not a deployment checklist. Use the linked operational documentation and the current code for instructions; several earlier runbooks describe rollout steps that have since changed.

## 1. Where we started

The original project was a small personal website built by Luis Mercado with Ruby on Rails and React, hosted on AWS Elastic Beanstalk. GitHub Actions built and deployed the application, Vite handled JavaScript and CSS, and CloudFront provided public HTTPS. The site did not need a relational database.

The original Rails/Vite integration was intentionally simple: Rails renders the HTML shell and Vite serves and builds React assets. Getting Fast Refresh working required the React preamble to load before application modules, using the Rails Vite helpers instead of adding a second frontend server in production. That design was worth retaining. See [the original architecture overview](architecture_deployment_overview.md).

The new goal was to make captaining an APA 8-ball team easier: manage players and weekly availability, study opponents and results, and eventually optimize lineups under the 23-point rule. The application would start as a private tool, not a replacement for APA's own services.

We chose to host the captain dashboard at [apa.luismercado.com](https://apa.luismercado.com), reuse the existing application and infrastructure, and keep incremental costs low. There was no need to operate a second Rails server merely to serve another hostname.

## 2. What we built and why

| Decision | Rationale |
| --- | --- |
| One Rails app, two hostnames | Reuse deployment, runtime, and frontend tooling without mixing the private dashboard with the public website. |
| Separate APA namespace, layout and React/Vite entry point | Keep routing, styles and authorization isolated; public deep links continue to work. |
| PostgreSQL with Rails Active Record and Neon | Add persistent users and sessions, with room for relational team and match data later, without operating a separate AWS database instance. |
| Invite-only administrator account | No public registration or shared initial password; a single-use email invitation establishes the first account securely. |
| One existing EB instance and CloudFront distribution | Keep the existing cost-conscious hosting model; add origin TLS rather than introduce a separate load balancer. |
| Automated migrations and recoverable email bootstrap | Make a normal deployment sufficient to bring schema changes forward while allowing temporary mail errors to be retried. |
| API discovery before domain modeling | Avoid guessing how APA identifies members, teams, sessions and results. Build against confirmed, authorized data contracts. |

### Architecture at the milestone

```mermaid
flowchart TD
    Public["Public website visitor"] --> CF["CloudFront · ACM HTTPS"]
    Captain["Captain · mobile browser"] --> CF
    CF -->|HTTPS; forward Host and session data| Proxy["NGINX · renewable origin certificate"]
    subgraph EB["Elastic Beanstalk · Amazon Linux 2023"]
      Proxy --> Puma["Puma / Rails"]
      Puma --> Router{"Exact hostname"}
      Router -->|Personal site| Personal["Public Rails layout + React"]
      Router -->|APA subdomain| APA["Private APA layout + React"]
    end
    APA --> DB[("Neon PostgreSQL")]
    APA --> SES["Amazon SES · invitation email"]
    SES --> Captain
    GitHub["GitHub Actions"] -->|Build, package, deploy| EB
```

Route 53 points the public hostnames to CloudFront. The origin hostname resolves to the EB environment instead. CloudFront-to-origin HTTPS protects the second leg of the connection, and private APA pages must not be cached or shared between sessions. Vite assets are built before deployment and served by the application. There is no live Vite development server in production.

Future read-only APA data access is deliberately absent from this diagram: the API integration had not been authorized or implemented at this milestone.

## 3. The implementation journey

The following sequence is based on merged GitHub PRs, related incident issues and production verification from December 19. Dates refer to US Eastern time.

### A. Establish the Phase 1 foundation

[Issue #2](https://github.com/luismerk/luismercado.com/issues/2) defined the first phase; [PR #3](https://github.com/luismerk/luismercado.com/pull/3) introduced Active Record and PostgreSQL, the host-constrained APA routes, separate layouts/entry points, a mobile-first dashboard shell, encrypted session cookies and database-backed session revocation.

The important boundary was scope: actual team rosters, schedules, player statistics and lineup recommendations would come later. The dashboard used empty states instead of fake statistics. We wanted a secure application foundation before handling league or player data.

### B. Upgrade the runtime independently

[Issue #4](https://github.com/luismerk/luismercado.com/issues/4) and [PR #5](https://github.com/luismerk/luismercado.com/pull/5) separated the runtime upgrade from the feature work. The owner wanted to stay on Ruby 3, so the chosen versions were Ruby 3.4.13, Rails 8.1.4.1, Puma 8.2.0 and Bundler 2.6.9. The Elastic Beanstalk platform was upgraded first and the effective Ruby runtime was verified on EC2. CI moved to Ubuntu 26.04 with locked dependencies.

This made the runtime change independently deployable and reduced the number of variables involved in debugging the APA feature. The PR added smoke tests for public routes, the Puma TCP listener and Unix socket. Later, the APA branch also updated the GitHub Actions versions whose action runtimes were still targeting deprecated Node 20; the application build itself continued using Node 20 at this milestone. Those are separate version concerns.

See [runtime rollout](ruby_rails_upgrade.md).

### C. Fix a production-only native extension failure

After the environment restarted, NGINX returned HTTP 502 when Puma failed to load a compiled Ruby extension. The error mentioned a missing `GLIBC_2.38` symbol in the date gem.

[Issue #6](https://github.com/luismerk/luismercado.com/issues/6) and [PR #7](https://github.com/luismerk/luismercado.com/pull/7) identified the root cause: GitHub Actions had packaged `vendor/bundle`, including native extensions compiled on Ubuntu 26.04, for deployment to Amazon Linux 2023. Passing smoke tests on the runner did not establish target-platform compatibility. Existing CloudFront caching also concealed the failure until the origin was tested without cache.

The fix introduced the shared `bin/package-deploy` script. It preserves compiled Vite assets but excludes preinstalled Ruby gems and runner Bundler configuration, allowing EB to install the locked gems on the actual target OS. CI now validates the same artifact used by deployment.

**Lesson:** a successful build is not proof that native binaries are portable, and an edge-cached homepage is not proof that an application origin is healthy.

### D. Encrypt the origin connection without adding another load balancer

Before enabling private authentication, it was necessary to protect traffic beyond CloudFront's viewer-facing TLS connection.

[Issue #8](https://github.com/luismerk/luismercado.com/issues/8) and [PR #9](https://github.com/luismerk/luismercado.com/pull/9) introduced a dedicated origin hostname and renewable Let's Encrypt TLS certificate terminated on the existing NGINX server. Certbot uses DNS-01 validation through a narrowly scoped instance-role permission. HTTPS ingress is restricted to CloudFront's origin-facing managed prefix list.

The rollout was staged: prepare DNS and permissions, deploy and issue the origin certificate, verify local HTTPS and the public site, then switch CloudFront to HTTPS-only. The first deployment appeared stuck while EB installed packages and Ruby gems and precompiled assets. Inspecting EB engine and hook logs showed progress, successful certificate issuance and NGINX reload. A direct local HTTPS request to the origin with the public Host header returned HTTP 200.

This avoided creating another paid load balancer and retained the original frontend. Later, direct public HTTP access was removed and the APA hostname was added to the existing distribution.

See [origin HTTPS runbook](origin_https.md). Certificate renewal and ingress restrictions should be rechecked over time and after instance replacement.

### E. Connect Neon and automate production setup

We chose Neon PostgreSQL rather than adding an AWS RDS instance. Separate development, test and production database configuration keeps test activity away from real data; the production URL is supplied through secret-backed EB configuration instead of source control.

We synced the already-deployed runtime, packaging and TLS fixes into the feature branch via [PR #10](https://github.com/luismerk/luismercado.com/pull/10). The Phase 1 PR was expanded to automate its three migrations and bootstrap the first administrator on deployment.

The leader-only EB container command invokes `script/apa_deploy.sh`. Migrations use a direct, TLS-enabled Neon endpoint rather than the pooled hostname, while the platform's automatic migration step is disabled to avoid competing migration paths. The old interactive-only production setup was superseded by automated deployment; intentional local account creation is still supported.

For invitations, AWS SES provided email delivery using a verified sending identity and a restricted instance role. DNS verification and a custom bounce domain were set up without replacing the domain's existing mail routing. SES was still in its sandbox, so recipient verification was required. The administrator invitation uses a short-lived single-use token stored only as a digest; the token is carried in a URL fragment and submitted with the password form. This design avoids embedding a password in the migration or source code.

See [APA invitations](apa-invitations.md) and [APA foundation](apa_foundation.md). The latter includes earlier rollout instructions; the current migration script and invitation runbook take precedence.

### F. Diagnose the first database migration failure

After the foundation merged, production failed before creating the new tables. PostgreSQL reported `fe_sendauth: no password supplied` even though the configured connection string contained a password.

[Issue #11](https://github.com/luismerk/luismercado.com/issues/11) and [PR #12](https://github.com/luismerk/luismercado.com/pull/12) changed the way the migration script derived the direct endpoint, preserving the existing URI credentials instead of parsing and reserializing the entire URL. Rails production configuration was also updated to resolve the password explicitly, and a preflight check verified its presence without printing it. Tests covered representative encoded credentials and the Rails configuration resolver.

The exact original point of password loss was not reproduced on the production instance, so we should not overstate the root cause beyond what the failure and fix established. The subsequent deploy completed all three database migrations successfully.

**Lesson:** verify the effective configuration the framework uses, not just the presence of an environment variable; preserve URL encoding, and never log secrets to debug credentials.

### G. Decouple database success from email delivery

With the database initialized, a subsequent deploy still failed because the SES CLI returned a nonzero exit status while sending the administrator invitation. Domain and recipient verification and IAM policy simulation had passed; the precise CLI failure was not yet established.

[Issue #13](https://github.com/luismerk/luismercado.com/issues/13) and [PR #14](https://github.com/luismerk/luismercado.com/pull/14) made recoverable invitation-delivery errors nonfatal during deployment while preserving fatal handling for migration, unexpected and configuration errors. The payload transport was changed from standard input to a private temporary JSON file, with automatic cleanup and allowlisted error categories. A failed send rolls back its invitation; the strict manual bootstrap task remains available for retry. An existing valid invitation is not repeatedly reissued on deploy.

The instance's SES authorization was subsequently adjusted to match the exact sender/recipient identity and configuration set requirements of the environment, and a redeploy successfully delivered the first administrator email. We did not conclusively isolate the original underlying CLI error.

**Lesson:** an unavailable notification service should not prevent an otherwise healthy application release. Retrying an email must respect token lifecycle, and diagnostic logs must not reveal the invitation payload.

### H. Fix the first real-world iPhone activation attempt

The first administrator received the email, opened the link on an iPhone, and submitted a password. Rails returned a generic HTTP 422 page.

Production logs proved that the request failed origin-based CSRF verification: the browser sent a null Origin under the activation page's `Referrer-Policy: no-referrer`. The invitation remained unused.

[Issue #15](https://github.com/luismerk/luismercado.com/issues/15) and [PR #16](https://github.com/luismerk/luismercado.com/pull/16) changed the activation page policy to `same-origin`, preserving cross-origin referrer protection while allowing the same-origin form POST. URL fragments are excluded from referrers. CSRF token and Origin checks stayed enabled. New integration coverage enabled actual forgery protection and checked both accepted same-origin submissions and rejected null/cross-origin or missing-token requests.

Both CI workflows passed, Elastic Beanstalk reported Ready/Green on the new application version, and the owner was able to reopen the original invitation, set a password and log in successfully on the iPhone.

**Lesson:** browser-specific security behavior must be tested with the protections actually enabled. Fix the policy interaction rather than disabling CSRF.

## 4. What was complete at the milestone

- The original website and the separate APA application were served from the same production stack.
- Ruby/Rails and GitHub Actions upgrades, checked deployment packaging, origin HTTPS and automated migrations were in place.
- The Neon schema had all three foundation migrations.
- An administrator invitation was delivered, redeemed, and the first login was verified on an iPhone.
- Application CI and Runtime CI passed for the final activation fix, and the deployment finished successfully with EB reporting Green/Ready.
- The team management and APA data integration features had not yet been implemented.

This is a functioning foundation, not a completed captain tool. No APA passwords, live league player records or credentials belong in this public repository. The infrastructure design was selected to reduce incremental costs, not to promise that every AWS service or Neon usage tier will always be free.

## 5. What comes next

The next milestone is [API discovery (issue #17)](https://github.com/luismerk/luismercado.com/issues/17). APA publishes an [API landing page](https://api.poolplayers.com/), [Help index](https://api.poolplayers.com/Help) and [Swagger UI](https://api.poolplayers.com/swagger/ui/index). Unofficial community clients report access to rosters, schedules, opponents and historical player results, but they do not establish authorized access or a stable developer authentication contract.

The next decision is whether APA will provide supported, scoped read-only access. Once that is clarified, we can validate sanitized data shapes and plan normalized models for teams, players, sessions and matches. We should keep dashboard authentication independent of APA, avoid collecting APA passwords, and retain a manual-entry/import path if API access is unavailable. No authenticated APA calls were performed in the discovery milestone.

[Issue #18](https://github.com/luismerk/luismercado.com/issues/18) and [PR #19](https://github.com/luismerk/luismercado.com/pull/19) add persistent repository-level coding-agent guidance to preserve the lesson from this day's work: always understand existing architecture and deployment semantics before making changes.

Potential subsequent features include player availability, weekly match planning, legal lineup calculation, then matchup statistics and recommendations as data quality permits.

## 6. Engineering practices worth retaining

- Split unrelated changes into independent issues and pull requests, especially platform upgrades and production hotfixes.
- Verify both CI workflows, review the exact artifact going to production and retain a rollback path.
- Observe deployment, origin health and actual user flows; do not rely only on cached homepage responses.
- Prefer database constraints and backward-compatible migrations. A failed deployment does not automatically reverse database changes.
- Keep production setup repeatable and idempotent, and distinguish mandatory schema changes from recoverable side effects.
- Treat security as part of feature correctness. Protect credentials, preserve CSRF, separate public/private caching and verify host isolation.
- Record what is confirmed, what is only a hypothesis and what remains untested. Do not turn an incident narrative into an outdated runbook.

The project advanced from an initial captain dashboard idea to a working, secure production foundation in one concentrated development session. The next phase is about reliable league data and useful captain workflows rather than adding more infrastructure.
