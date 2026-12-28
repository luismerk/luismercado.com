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

Use Node.js 24 for frontend tooling, including native TypeScript ESLint configuration.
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

## Frontend TypeScript

Rails remains the backend and Vite the frontend compiler. All application source
under `app/javascript/` uses TypeScript or TSX, including the public site, APA
dashboard, Pool Tracker, shared analytics and all three Rails Vite entrypoints.

- Strict TypeScript checking is required; `allowJs` is disabled and ESLint rejects
  first-party JavaScript source. Do not add explicit `any` or suppression directives.
- Run `npm run check:typescript`, `npm run typecheck` and `npm run lint` before opening a PR. Vite builds alone do
  not type-check source code; Application CI runs the compiler separately.
- Preserve Node's native unit-test imports (explicit file extensions) and existing
  coverage thresholds. TypeScript used by those tests must use erasable syntax.
  Unit, component and interactive tests now use TypeScript. Vite and Vitest
  configurations are also type-checked, with PostCSS configured directly in both.
- The shared contracts in `app/javascript/types/` describe Rails snapshots, historical
  observations, synchronization progress, and practice match/game responses. They
  intentionally allow missing historical fields where older snapshots may omit them.
  TypeScript does not by itself validate untrusted JSON at runtime. Rails remains
  authoritative for authorization, scoring rules, and revision conflicts.

Vite, Vitest and ESLint configuration use TypeScript. Ruby, shell scripts,
YAML and JSON remain in their native formats. Generated assets and dependencies
are not first-party TypeScript sources.

## Frontend readability standards

- Keep lines within 120 characters, use one statement per line and braces for control flow.
- Prefer focused modules (400 lines) and functions/components (100 lines). Extract named components, hooks and pure calculations rather than hiding complexity in inline JSX callbacks.
- Limit cyclomatic complexity to 15, nesting depth to 3 and positional parameters to 4. Avoid nested ternaries; use named variables or explicit branches.
- Use Prettier for TypeScript and JSX formatting: `npm run format` applies formatting and `npm run format:check` verifies it in CI. ESLint retains structural readability checks and an explicit line-length audit.
- Keep business logic outside JSX. Use descriptive names and typed props. Do not bypass readability rules with blanket disables or split code mechanically just to meet a limit.
- The initial rollout reports warnings via `npm run lint` without blocking unrelated changes. Resolve existing warnings in focused refactoring PRs, preserve behavior with tests, then promote the rules to errors and enforce zero warnings in CI.
