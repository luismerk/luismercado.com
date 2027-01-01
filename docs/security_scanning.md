# Rails security scanning

[Brakeman](https://brakemanscanner.org/) statically scans the Rails backend for security vulnerabilities.
It runs as an independent required-to-pass job in `.github/workflows/brakeman.yml` on pull requests and main branch pushes. Findings are not automatically suppressed.

## Run locally

From the repository root, using Ruby 3.4.13:

```sh
bundle install
bundle exec brakeman --no-pager
bundle exec brakeman --no-pager --format json --output brakeman-report.json
```

Brakeman is in the development/test bundle group. Do not use `--skip-files`, `--ignore-model-output`, or broad ignore rules just to make CI green. Inspect the JSON report artifact produced by CI for details.

## Triage and fixes

1. Review each finding's confidence, check type, file, line, and data flow against the actual authorization and validation path.
2. Fix genuine vulnerabilities in code and add regression tests. Prioritize high-confidence SQL injection, command execution, unsafe deserialization, authentication, and authorization defects.
3. For a legitimate false positive, document the source, compensating controls, and why it cannot be exploited before adding an exact-fingerprint entry via `bundle exec brakeman -I`. Keep suppressions narrow and review them after related code changes.
4. Re-run the scan and relevant tests after each remediation. Do not treat a passing scan as a substitute for testing or code review.

There is deliberately **no baseline ignore file** in this initial configuration. The first CI scan must establish and triage the real warning inventory before exceptions are introduced. See issue #500 for follow-up triage.
