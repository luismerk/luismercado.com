# APA Captain — Phase 1

One Rails application and Vite build, with independent host-based routing, layout and JavaScript entrypoint. The public site is unchanged; the APA subdomain is private. See issue #2.

## Local development

From your repository checkout, use Ruby 3.4.13 (Bundler 2.6.9) and Node 20 (matching CI). Install PostgreSQL locally (or use a dedicated Neon development database) and ensure your local PostgreSQL role can create databases.

```sh
bundle install
npm ci
bin/rails db:prepare
bin/rails apa:create_user
npm run dev
```

Open http://apa.localhost:3000 (or the port printed by Rails). If your resolver does not resolve it, add `127.0.0.1 apa.localhost` to your local hosts file. Existing public frontend: http://localhost:3000. Vite stays on the existing port 3036. `APA_HOST` overrides the exact hostname (no port). The first account is provisioned interactively; there is no public signup or email reset. Passwords are at least 12 characters and subject to bcrypt's byte limit. Login cookies are encrypted, host-only, secure in production and backed by revocable, expiring database sessions. Use `bin/rails apa:prune_sessions` periodically. Rails login throttling is per application process. Production also has a shared NGINX POST throttle across Puma workers on the single instance.

Development uses `DEV_DATABASE_URL` when set, otherwise the local database. Testing uses `TEST_DATABASE_URL` or an isolated local database. Production uses `DATABASE_URL` (Neon). Never point a test database at live data. No credentials belong in this public repository.

```sh
RAILS_ENV=test bin/rails db:prepare
RAILS_ENV=test bin/vite build
bin/rails test
npm run lint
bin/vite build
```

## Production rollout checklist

### Already configured (December 19, 2026)

- Ruby 3.4.13, Rails 8.1.4.1, single-instance Elastic Beanstalk on AL2023 in us-east-1; deployment timeout 30 minutes.
- Neon project `luismercado`, database `apa_production`, also in us-east-1. The app's connection is stored in an encrypted SSM parameter referenced by the EB environment. `APA_HOST=apa.luismercado.com` is set.
- One existing CloudFront distribution for both sites, using the existing ACM wildcard certificate. The default behavior disables caching, forwards viewer headers (including Host), cookies and query strings, allows POST/DELETE, and redirects viewer HTTP to HTTPS.
- The origin is `origin.luismercado.com` (DNS to EB), HTTPS-only on port 443, using an automatically renewed Let's Encrypt certificate on NGINX. The instance security group accepts HTTPS from the AWS CloudFront origin-facing prefix list; public port 80 was removed. Verify that this restriction survives an environment rebuild and keep certificate expiry monitored.
- Route 53 A and AAAA aliases for `apa.luismercado.com` point to the existing distribution. Until Phase 1 is deployed, the subdomain renders the public app.

### Before merging PR #3

Main automatically deploys. Run the additive Rails migrations once from a trusted local checkout of the current feature branch. Obtain the **direct**, TLS-enabled connection string for the intended Neon branch and database `apa_production` from the Neon console, using the app's database owner/role. Do not use a pooled URL for migrations or commit the URL. Test on an isolated branch first, not live data. Provision the captain account interactively.

```bash
git fetch origin
git switch feature/apa-foundation
git pull --ff-only
bundle install
# In bash, enter the direct Neon URL without echoing it or storing it in history:
(
  set -e
  read -rsp 'Direct production DATABASE_URL: ' DATABASE_URL; echo
  export DATABASE_URL RAILS_ENV=production SECRET_KEY_BASE_DUMMY=1
  ruby -ruri -e '
    begin
      url = URI.parse(ENV.fetch("DATABASE_URL"))
      tls = URI.decode_www_form(url.query.to_s).to_h["sslmode"]
      abort "Expected direct Neon apa_production URL with TLS" unless
        %w[postgres postgresql].include?(url.scheme) &&
        url.host&.end_with?(".neon.tech") && !url.host.include?("-pooler") &&
        url.path == "/apa_production" && %w[require verify-ca verify-full].include?(tls)
    rescue
      abort "Invalid database URL"
    end
  '
  bin/rails db:migrate
  bin/rails db:migrate:status
  bin/rails apa:create_user
)
```

Use a direct connection with `sslmode=require` or stronger. The dummy Rails secret is only for these one-off local tasks, never for serving production traffic. Confirm both migrations show up and that account creation succeeds. No production password should be sent in chat or logged in CI. The deployment workflow intentionally does not automatically migrate or provision users. Verify pg/bcrypt resolve on AL2023 when EB bundles dependencies.

### After deploying

- Verify `/up` and both public-site and APA routes. Confirm the APA root redirects to login and does not render the public fallback. Check login/logout, CSRF, API authentication, secure host-only cookies, session expiration, and no-store responses through CloudFront.
- Confirm NGINX shared POST throttling returns HTTP 429 when its budget is exhausted (30 requests per minute sustained, burst 10). GET/HEAD, including the public site, remain unaffected. The only legitimate POST route currently is APA login; all POSTs share a budget intentionally so arbitrary forwarded Host/IP headers cannot evade it. This works across workers on the single-instance topology, but is not a distributed per-client WAF. Revisit before scaling or introducing other POST routes; a flood can temporarily exhaust the shared login budget. Rails retains its existing per-process throttle. Consider WAF per-client rate limits, protected logging and audit alerts if traffic warrants them; no new paid service is introduced by this change.
- Confirm direct-origin HTTP and HTTPS are not publicly reachable outside the allowed network; verify error response caching does not expose private content. Review log redaction and keep secrets out of logs.

Phase 2 adds team/roster/match management; the dashboard deliberately uses empty states rather than invented statistics. No APA integration is performed.
