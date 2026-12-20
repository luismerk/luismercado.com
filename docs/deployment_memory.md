# Deployment memory and recovery

## Incident and cause

On December 19, 2026 (Eastern time), several Elastic Beanstalk deployments stalled in the managed platform's Bundler installation. The kernel killed Bundler under memory pressure on the small EC2 instance; the CloudFormation deployment daemon (`cfn-hup`) also became unstable. Repeated deployments and abort requests did not resolve the underlying problem.

Recovery added a 1 GiB disk-backed swap file, persisted it in fstab, and rebooted the instance. The application recovered before the Elastic Beanstalk control plane finished aborting the old operation. Once it was Ready/Green again, the GitHub Actions retry completed in under three minutes. The swap file survived reboot; it would not survive instance replacement without automation.

## Build-time configuration

The AL2023 Ruby platform installs production gems itself after the prebuild hooks. The first hook, `.platform/hooks/prebuild/00_configure_build_memory.sh`, replaces the redundant prebuild `bundle install`:

- If physical memory is below 1 GiB, provision exactly 1 GiB of disk-backed swap at `/swapfile-apa-extra` and configure local Bundler jobs to 1. Leave existing zram or other swap alone.
- Reuse the existing managed swap file (including that created during incident recovery); never reformat or replace an existing file. Verify root ownership, restricted permissions, size and swap signature before use. Activate if needed, and add the fstab entry only once.
- Require at least 2 GiB of free disk before creating the file, reserving at least 1 GiB for other files. Report insufficient capacity or an unsafe/conflicting existing file explicitly rather than silently continuing.
- On a larger instance, don't allocate new swap or limit Bundler jobs; retain and validate an already-managed swap file.

No extra EC2 instances, EBS volume or database service are required. Swap uses disk capacity and is slower than RAM. Monitor free disk, deployment time and memory pressure before considering a larger instance.

The hook runs on application deployments and fresh instance bootstrap. It does not run as part of local development; the regression test uses temporary files and mocks privileged operations.

## Deployment triggers

Main pushes containing application, configuration, or workflow changes still deploy automatically. Changes restricted to `docs/**`, `README.md`, and `AGENTS.md` do not trigger production deployment. Pull-request CI is unchanged for documentation changes. To deploy intentionally, choose **Deploy to Elastic Beanstalk → Run workflow** in GitHub Actions and select `main`. Other branches cannot deploy. The concurrency group prevents concurrent production deployment jobs and does not cancel an active one; GitHub may replace an older pending job with a newer one.

## Diagnose a stalled deployment

1. Check the GitHub Actions deploy step and Elastic Beanstalk events; Grey during Updating is not by itself a failure.
2. On the instance, using authorized SSM or SSH, inspect:
   ```sh
   sudo tail -n 80 /var/log/eb-engine.log
   sudo tail -n 40 /var/log/eb-hooks.log
   sudo journalctl -k --no-pager | grep -Ei 'oom-kill|out of memory|killed process'
   free -m
   swapon --show
   df -h /
   sudo systemctl show cfn-hup nginx web -p ActiveState -p NRestarts
   ```
   Inspect logs locally and redact secrets before sharing. Check whether Bundler/compiler processes are still progressing. Do not repeatedly abort or retry a healthy compilation.
3. If OOM is confirmed, check the managed swap file and free disk. A failed hook reports unsafe files or insufficient disk directly; investigate rather than overwriting arbitrary files, reducing permissions, or disabling existing swap.
4. Abort a genuinely stuck deployment through Elastic Beanstalk. An in-progress instance command may be non-cancellable until its configured timeout (previously 30 minutes plus orchestration overhead). Do not assume abort has finished just because the site responds.
5. If the instance is unhealthy and reboot is justified, obtain approval; verify persistent swap, healthy daemon and application startup afterward. Rebooting may trigger the platform's startup deployment. Do not rebuild or terminate a healthy environment merely to clear a control-plane state. Escalate to AWS if it remains stuck beyond the command timeout and reasonable reconciliation time.
6. Only once the environment is Ready and no competing GitHub job exists, retry once. Verify the intended `github-<sha>` version, **Ready / Green**, a successful GitHub Actions run and both public hosts:
   ```sh
   curl -fsS -o /dev/null -w '%{http_code}\n' https://luismercado.com/
   curl -fsS -o /dev/null -w '%{http_code}\n' https://luismercado.com/up
   curl -sS -o /dev/null -w '%{http_code}\n' https://apa.luismercado.com/
   curl -fsS -o /dev/null -w '%{http_code}\n' https://apa.luismercado.com/up
   ```
   Expect 200, 200, 302 (unauthenticated login redirect), and 200 respectively. Verify authenticated APA flows separately using an authorized account. Do not expose credentials, cookies or database URLs.

## Verification and rollout

Run `bash script/test_build_memory.sh` for mocked fresh provisioning, repeated invocation, recovery adoption, reboot reactivation, larger instances and unsafe/failure scenarios. CI also verifies the hook is included in the deployment archive. The first real deployment must confirm the existing managed swap is reused, Bundler uses one job, and no new OOM events occur. A real fresh-instance bootstrap should be verified during the next planned replacement or in an explicitly approved temporary environment, not by replacing the sole healthy production instance to test it.

## CloudWatch deployment logs

The source bundle requests native Elastic Beanstalk instance log streaming using [04_cloudwatch_logs.config](../.ebextensions/04_cloudwatch_logs.config), with seven-day retention and logs retained through environment termination until expiry. No additional agent or instance is installed by our application. CloudWatch charges may apply to ingestion, retention and queries; inspect usage before expanding log coverage. Native streaming includes platform and proxy logs; do not enable verbose application logging or collect secrets.

Before rollout, verify the environment's effective `aws:elasticbeanstalk:cloudwatch:logs` options and the EC2 instance profile's CloudWatch Logs permissions; environment-applied settings override repository defaults. If an explicit conflicting option exists, review an environment configuration change separately. See [AWS log streaming setup](https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/AWSHowTo.cloudwatchlogs.html).

After an approved deployment, verify the expected version is Ready/Green, effective `StreamLogs=true`, seven-day retention, and recent events in `/aws/elasticbeanstalk/<environment-name>/var/log/eb-engine.log` in CloudWatch Logs (us-east-1). The Elastic Beanstalk Logs page also exposes streamed groups. Compare log timestamps while a deployment is Updating/Grey; diagnose the actual outstanding step rather than automatically retrying. The native stream may not include kernel OOM events or every hook log; use the existing SSH/SSM runbook where necessary. Restrict access to these logs and never copy sensitive content into GitHub.

To stop ingestion, disable instance log streaming in the environment's Updates, monitoring, and logging configuration, then reconcile the source-controlled default. Existing data expires under the retention policy; do not delete logs without approval. Do not represent the configuration as live until verified in AWS.
