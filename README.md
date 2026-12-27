# Personal Site
Rails 8 + React 19 site deployed to AWS Elastic Beanstalk with GitHub Actions CI/CD, HTTPS, and CloudFront.

## Features
- Ruby 3.4.13 + Rails 8.1.4.1
- React 19 + React Router 7
- Responsive CSS
- Elastic Beanstalk production-ready
- HTTPS via ACM + CloudFront
- CI/CD with GitHub Actions

## Initial Setup
```
rbenv install 3.4.13
rbenv shell --unset
rbenv local 3.4.13

gem install bundler -v 2.6.9
bundle install
npm ci

gem install foreman

npm run dev

```

See [Ruby/Rails rollout](docs/ruby_rails_upgrade.md) before deploying the runtime upgrade.

## APA Captain Dashboard

See [APA Foundation](docs/apa_foundation.md) for PostgreSQL setup, local host routing, authentication, tests, and production rollout requirements.

See [APA project history](docs/apa_project_history.md) for the implementation journey, architecture decisions, production incidents, fixes, and lessons learned through the first successful administrator login.

See [deployment memory and recovery](docs/deployment_memory.md) for build swap, deployment triggers, and recovery steps.

## Frontend TypeScript migration

Keep Rails as the backend and Vite as the frontend compiler. JavaScript and TypeScript
can coexist while the React frontends are migrated in focused PRs.

- New or migrated frontend modules use `.ts` or `.tsx` with strict TypeScript checking.
- Run `npm run typecheck` and `npm run lint` before opening a PR. Vite builds alone do
  not type-check source code; Application CI runs the compiler separately.
- Existing JavaScript is not yet strictly type-checked. Avoid explicit `any`,
  suppression directives, and unchecked assertions in migrated modules; type API
  responses at the Rails boundary based on actual response contracts.
- Preserve Node's native unit-test imports (explicit file extensions) and existing
  coverage thresholds. TypeScript used by those tests must use erasable syntax.

Migration order: foundational tooling, shared utilities and API contracts, public
site, pool tracker, APA dashboard, then remaining tests and JavaScript-only tooling.

The shared contracts in `app/javascript/types/` describe the fields consumed from
Rails snapshots, historical score observations, and practice match/game responses.
They intentionally allow missing historical fields where previous snapshots may
not contain them. Shared analytics and the public React site are typed; the
remaining APA and Pool views will adopt these types as their API consumers are
converted. TypeScript does not by itself validate untrusted JSON at runtime.

The Pool Tracker entrypoint, navigation, official/practice comparison and shared
scoring screen are now TypeScript. Practice metadata, scoring commands, edits,
preferences and saved responses use the Rails-derived contracts in
`app/javascript/types/practice.ts`. Rails still validates all scoring rules and
revision conflicts; frontend types are not a substitute for server validation.
