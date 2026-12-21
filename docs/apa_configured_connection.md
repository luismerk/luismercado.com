# Server-managed APA connection

Part of #17/#30/#34. This is the owner-requested normal dashboard workflow:
no token form or test button is required for the server-managed connection.
The explicitly enabled administrator-only temporary probe remains visible as a
separate troubleshooting source; it can be selected for the current signed-in dashboard
session but never sets or replaces the AWS credential.

## Prerequisites (default off)

Use a credential supported and permitted for persistent server-side APA API
access, with documented read-only scope for the viewer's teams. Do not put a
copied browser Authorization header, website session token, password or
unverified credential in persistent configuration. An expiry date alone does
not establish supported usage. Provider authentication format, token lifecycle,
rate limits, roster access and actual response contracts must be confirmed.
The current fixed-query transport remains the already implemented experimental
GraphQL contract; this change does not establish APA's approval or a supported
authentication flow. If the provider's supported auth uses a different
protocol, implement that adapter rather than trying credential variants.

## Configuration

Use an AWS Secrets Manager secret or SSM SecureString reference in Elastic
Beanstalk's environment secrets namespace, not a plaintext environment property,
GitHub secret, source file or chat. Set these server-side values only after
credential issuance/scope verification and rollout approval:

- APA_API_ENABLED=true: opt in to the normal configured connection.
- APA_API_OWNER_EMAIL: exact normalized email of the one authorized dashboard
  administrator bound to the credential (not any administrator). Verify the
  credential belongs to this user's APA membership.
- APA_API_AUTHORIZATION: the supported Authorization header value supplied via
  the secret reference. No frontend exposure, storage in the database, logging
  or request parameters. Rotate/revoke according to provider instructions.
- APA_API_ROSTER_ENABLED=true: separate gate after roster scope is verified.

Missing configuration fails closed. The configured workflow is separate from
the existing APA_TEMPORARY_CONNECTION_ENABLED / APA_TEMPORARY_ROSTER_ENABLED
flags. After a successful test, the temporary form remembers its submitted
credential in a Rails-encrypted, HttpOnly, host-only cookie bound to the active
login session for team or roster requests, including a user-initiated Team page reload.
The initial Test connection requires explicit authorization confirmation. If the credential exceeds the cookie size limit, it stays in
memory in the current tab and the form reports this limitation. It
never replaces the configured credential. When selected, the temporary source
is used for live team lookups when opening or reloading Team and for
explicitly confirmed roster lookups across dashboard navigation; its retrieved team list stays in memory and the automatic configured
card is suspended to avoid competing requests. The source remains selected after
credential rejection until the operator enters a replacement or explicitly
chooses the configured connection. Saved history, stats, lineups and Practice
use local data, not the temporary credential. The token clears on provider expiry/rejection,
invalid credential, dashboard sign-out/session expiry or manual Disconnect;
transient failures and rate limits do not clear it. No JavaScript-accessible
local/session storage, database retention or background refresh. A page reload restores the source
and retrieves the team list once from the remembered authorization. Disable the
temporary exception after successful supported rollout.

## Behavior and limits

When the configured connection is selected, the Team screen loads the owner's
live 8-ball list automatically; selecting
a team loads a roster if permitted. The configured connection requires no token
prompts or test button. The separate temporary form is shown only when its
existing flags and administrator checks allow it. No manual league-data forms
or writes. Calls are authenticated same-origin JSON
POSTs with CSRF, shared proxy throttling (30 requests/minute with a burst of 10),
no-store responses and fixed operations. Neither APA connection has a separate
controller cooldown; explicitly confirmed temporary requests and normal configured
team switching use the shared proxy budget. Upstream APA rate limits remain
respected, and throttling does not clear the temporary token. Configured roster requests re-check viewer membership
before retrieval. No caller-selected token, URL or query. Credentials stay on
the server. Legacy saved records remain labeled and independent.

Currently only team list and names/skill levels are available through these
fixed operations. This PR does not add unverified stats/history queries,
background sync, historical persistence or live opponent data. Confirm the
actual roster response first, then extend with validated statistics contracts
and the normalized batch approach (#51). An auth failure must be resolved
by the operator, not by retrying with copied credentials.

## Verification

Run the focused test and both CI workflows:
`RAILS_ENV=test bin/rails test test/integration/apa_configured_connections_test.rb`.
Synthetic fixtures only. No AWS changes or live calls during CI. After a reviewed
deployment, verify correct owner access, no other-user access, real roster output,
and the absence of the configured credential in browser responses. With both
modes enabled, verify the separate temporary form still works and does not
change the configured connection. Revert by disabling
APA_API_ENABLED; no migrations or additional infrastructure required.
