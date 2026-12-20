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
