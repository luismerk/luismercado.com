# Ruby 3.4 / Rails 8.1 rollout

Issue #4. This change does not introduce APA routes, Active Record, authentication, or database requirements.

## Preflight
- Ruby 3.4.13, Rails 8.1.4.1, Puma 8.2.0, Bundler 2.6.9. Rails defaults remain 8.1.
- Verify the actual environment, platform, application version and region; save configuration and retain the known-good application package.
- Target Ruby 3.4 AL2023, platform 4.15.8 or a compatible newer patch; verify available runtime matches the Gemfile.
- Main pushes deploy automatically. Do not merge until the coordinated platform/application transition is prepared.

## Deploy
The existing release pins Ruby 3.3.10, so do not upgrade the platform independently and expect the current bundle to install. Prefer a temporary test/blue-green environment if an interruption is unacceptable. For the lower-cost in-place route, schedule a maintenance window, prepare the new application bundle from this branch, and coordinate the version and platform update to the same environment (AWS CLI update-environment supports version-label and platform-arn). Confirm policy settings, platform hooks and target compatibility first; record the prior platform ARN and application version label. Avoid merging until the deployment order is agreed and the runtime has been verified.

## Validate and rollback
- Confirm healthy EB instances, nginx/Puma socket and TCP listener, homepage, deep links, Vite assets and CloudFront HTTPS.
- If needed, restore both the prior platform and application version together, or swap back to the retained original environment for blue/green. Check the GitHub Actions deployment target if switching environments.
- Once stable, merge/sync main into the APA branch, reconcile its lockfile, and run the APA CI again before deploying Phase 1.

References: [AWS platform upgrades](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.platform.upgrade.html), [AWS blue/green](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/using-features.CNAMESwap.html).
