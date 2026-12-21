# APA production rollout: administrator invitation

Before merging the foundation PR:

- Keep the production Neon connection in the existing Elastic Beanstalk secret-backed DATABASE_URL. It must point to apa_production and require TLS. The migration script derives the non-pooled endpoint for advisory locks.
- Set APA_BOOTSTRAP_ADMIN_EMAIL, APA_INVITATION_FROM_EMAIL, APA_HOST and optionally APA_SES_REGION (defaults to us-east-1) in the environment. Do not put actual addresses or credentials in source.
- Set RAILS_SKIP_MIGRATIONS=true so the explicit leader-only migration command owns schema changes rather than platform-managed migrations.
- Verify SES sending identity and recipient in the selected Region, and grant the instance role ses:SendEmail scoped to the sending identity and sender. The AWS CLI must be installed on the instance.
- Deploy through the normal GitHub Actions workflow. The leader-only container command migrates the database then attempts the bootstrap invitation; an expected email delivery error rolls back the invitation, logs a safe diagnostics category, and allows the application deployment to complete. Database or unexpected errors still fail deployment. Schema changes are not rolled back automatically if deployment fails.

The administrator receives a single-use link valid for 24 hours. The token lives in a URL fragment (not the access log) and is submitted only when the password form is posted. Only its digest is stored. An existing valid invitation is not re-sent on subsequent deployments; an expired invitation is replaced. Public registration and team membership management remain unavailable. Administrator-issued practice invitations are described below. The app-wide admin role is separate from future team captain memberships.

If delivery fails or an invitation expires, run `bundle exec rails apa:bootstrap_admin` in production (with the same environment, as webapp), or redeploy. Once an admin exists the task does nothing. A different email with an outstanding invitation or a pre-existing member requires deliberate operator resolution; there is no automatic elevation. SES delivery and database commit cannot be atomic: in the rare event the send succeeds but the database transaction rolls back, the received link is invalid and the next deployment issues a new one.

Do not merge until both CI and the production SES prerequisites are verified.


## Practice-only account invitations

An authenticated app administrator can open **Invite players** in the dashboard navigation and enter an email address. The page lists practice invitations with their status and expiry. An existing valid invitation is not sent again; submitting the same address after its expiry issues a new link. Existing users and non-practice invitations cannot be overwritten or promoted.

The email uses the existing SES identity and activation flow, with a 24-hour single-use token stored only as a digest. The recipient chooses a password and receives the server-assigned `practice_only` role. The invitation does not create a user until activation succeeds. Delivery failures roll back issuance. No public registration, admin elevation, or team membership is offered.

Practice-only users land on `/practice` on sign-in. They see only the Practice navigation and can access their own practice matches and display-name preference. Other APA pages redirect to Practice, and captain APIs return 403. New captain controllers inherit default-deny access for this role; only explicit practice/authentication actions are exempt.

The normal deploy runs the role-constraint migration. No new AWS secrets or infrastructure are needed, but SES must permit sending to the intended recipients (in the SES sandbox, recipients must be verified). Verify delivery to a permitted address before relying on invitations.
