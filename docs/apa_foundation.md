# APA Captain — Phase 1

One Rails application and Vite build, with independent host-based routing, layout and JavaScript entrypoint. The public site is unchanged; the APA subdomain is private. See issue #2.

## Local development

From your repository checkout, use Ruby 4.0.10 (Bundler 4.0.20) and Node 20 (matching CI). Install PostgreSQL locally (or use a dedicated Neon development database) and ensure your local PostgreSQL role can create databases.

```sh
bundle install
npm ci
bin/rails db:prepare
bin/rails apa:create_user
npm run dev
```

Open http://apa.localhost:3000 (or the port printed by Rails). If your resolver does not resolve it, add `127.0.0.1 apa.localhost` to your local hosts file. Existing public frontend: http://localhost:3000. Vite stays on the existing port 3036. `APA_HOST` overrides the exact hostname (no port). The first account is provisioned interactively; there is no public signup or email reset. Passwords are at least 12 characters and subject to bcrypt's byte limit. Login cookies are encrypted, host-only, secure in production and backed by revocable, expiring database sessions. Use `bin/rails apa:prune_sessions` periodically. Login throttling is per application process; production edge/global throttling is a rollout requirement.

Development uses `DEV_DATABASE_URL` when set, otherwise the local database. Testing uses `TEST_DATABASE_URL` or an isolated local database. Production uses `DATABASE_URL` (Neon). Never point a test database at live data. No credentials belong in this public repository.

```sh
RAILS_ENV=test bin/rails db:prepare
RAILS_ENV=test bin/vite build
bin/rails test
npm run lint
bin/vite build
```

## Production rollout checklist (not performed by this branch)

0. Before merging (main deploys automatically), plan and test an Elastic Beanstalk Ruby 4.0 AL2023 platform upgrade. AWS platform 4.15.8 provides Ruby 4.0.10, RubyGems 4.0.20 and Puma 8.2.0; verify the actual environment platform and stage the transition safely. Do not deploy the Ruby 4 release onto a Ruby 3.3 environment. No AWS infrastructure changes are made by this branch.
1. Create a Neon project in a region close to the EB environment. Set a TLS-enabled PostgreSQL connection URL and `APA_HOST=apa.luismercado.com` in EB environment variables; use an existing strong Rails secret key across all instances. Confirm native pg/bcrypt availability on the target architecture and install libpq headers if using source gems.
2. Before rolling out this release, run the included additive migrations once from a controlled environment (with the new code, production environment, correct secrets and a direct Neon URL for migrations). Do not run migrations from every EB instance. Ensure database connectivity, provision the first user using the interactive task, and verify migration status. The deploy workflow intentionally does not automatically migrate or provision infrastructure.
3. Create a CloudFront distribution for the APA hostname using a certificate in us-east-1 and the existing ALB as HTTPS origin. Forward the viewer host, cookies, query strings and necessary headers; allow POST/DELETE; disable caching of app HTML/API/login/logout, and only cache fingerprinted static assets. Use HTTPS viewer redirect and zero error cache TTLs for private paths.
4. Verify the ALB origin TLS certificate covers the forwarded hostname, and configure origin access restrictions and host authorization after confirming existing public DNS/ALB health checks. The existing production `assume_ssl` and `force_ssl` configuration relies on a trusted proxy. Do not expose internal origin or trust arbitrary forwarded headers.
5. Confirm `/up` returns success at the ALB health endpoint; confirm public-site deep links and asset cache are unaffected. Add DNS alias/CNAME only after validation.
6. Test login/logout, CSRF, no-store caching, no public-site fallback, and expiration through CloudFront. Review production rate limiting at the edge before allowing traffic.

Phase 2 adds team/roster/match management; the dashboard deliberately uses empty states rather than invented statistics. No APA integration is performed.
