# Ruby readability and RuboCop

Issue #499 introduces Rails-aware RuboCop and incremental Ruby maintainability
enforcement. The first linted Ruby service is
`app/services/apa/history_score_reconciliation.rb`. The existing Ruby codebase
is not yet globally lint-clean, so additional paths should enter the enforced
scope after small, behavior-preserving refactors and tests rather than blanket
cop exclusions.

## Local commands

```sh
bundle install
# The dedicated lint workflow installs RuboCop separately until the lockfile is updated.
gem install rubocop rubocop-rails
rubocop app/services/apa/history_score_reconciliation.rb --format progress
bundle exec rubocop app/services/apa/history_score_reconciliation.rb --format offenses
bundle exec rubocop app/services/apa/history_score_reconciliation.rb --format json > /tmp/rubocop-enforced.json
```

To inspect **all** application Ruby for the remaining backlog without
blocking unrelated pull requests:

```sh
rubocop --ignore-unrecognized-cops \
  app config lib script test --format offenses
```

The broad audit is informational and does not use a generated baseline of disabled cops. Review its findings, add characterization
tests for affected behavior, refactor a focused area, and extend the list of paths checked in the CI RuboCop command before merging. Do not use `--auto-correct-all`
without manually reviewing the diff. In particular, Rails query behavior and
historical-data reconciliation must remain unchanged.

## Standards

* Lines should be 120 characters or fewer.
* Keep methods near 25 lines and classes near 150 lines.
* Limit ABC score to 30, cyclomatic/perceived complexity to 12 and nesting to 3.
* Favor small named operations over deeply nested branches and repeated
  calculations. Don't hide code quality problems with global suppressions.

Application CI runs the enforced RuboCop scope. The remaining codebase is
a follow-up cleanup backlog, not automatically exempt from these standards.
