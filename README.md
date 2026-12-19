# Personal Site
Rails 8 + React 19 site deployed to AWS Elastic Beanstalk with GitHub Actions CI/CD, HTTPS, and CloudFront.

## Features
- Ruby 4.0.10 + Rails 8.1.4.1
- React 19 + React Router 7
- Responsive CSS
- Elastic Beanstalk production-ready
- HTTPS via ACM + CloudFront
- CI/CD with GitHub Actions

## Initial Setup
```
rbenv install 4.0.10
rbenv shell --unset
rbenv local 4.0.10

gem install bundler -v 4.0.20
bundle install
npm ci

gem install foreman

npm run dev

```

## APA Captain Dashboard

See [APA Foundation](docs/apa_foundation.md) for PostgreSQL setup, local host routing, authentication, tests, and production rollout requirements.
