# Temporary APA own-team connection

Issue #26 is a deliberately limited experiment while supported API access remains unresolved in #17. The owner approved temporary use during development, including on the private production dashboard. This does not establish APA's permission or provide official developer credentials. Use it only for your own account and data you are authorized to access; consult [APA's terms](https://poolplayers.com/legal/apa-terms-of-use-agreement/).

## Using the experiment

An administrator who is signed in to the private APA dashboard can open **Team → Temporary APA connection**. Enter the short-lived Authorization header value belonging to your own Member Services account exactly as provided (not a password), confirm authorized personal use and choose **Test connection**. Never send the token through chat, email, issue comments, or GitHub. The token is submitted over HTTPS for one request, then discarded by the application; it is not stored in React state, local storage, cookies, a database, AWS environment properties or configuration files. The browser token field is cleared on submission. Do not save it with a password manager.

A successful response lists only the teams associated with the token's viewer: name, reported division format and transient external team identifier. No team data is persisted or automatically imported into the manual roster. An empty team list can be a valid response. Expired or rejected tokens require another explicitly supplied token; there is no refresh, background sync, or fallback scraping.

## Implementation and boundaries

The reported endpoint is `https://gql.poolplayers.com/graphql`, as described by [apacap](https://github.com/rgomezjnr/apacap) and [APA Match-Up](https://github.com/designcourse/apa-matchup). Those projects are evidence of an unofficial interface, not official access documentation. The header value is forwarded unchanged, whether raw or explicitly Bearer-prefixed; the connector never adds a prefix, tries a second authorization format, or forwards other authentication schemes. The intentionally reduced query asks for only the viewer's own team IDs/names/division types. The GraphQL operation is a read-only query transported using POST; it has no variables, arbitrary team IDs, mutations, player or opponent data, member identifiers, or personal contact details. It uses a fixed destination with certificate/hostname verification, no proxy, redirect, automatic retry, or imitation of the official client's headers. If the provider rejects the request, stop instead of trying to evade its controls.

The private dashboard uses its existing authenticated session, admin authorization, CSRF/Origin checks, HTTPS and no-store behavior. The endpoint accepts a JSON body only, with no query-string input. Rails' existing `:token` parameter filter redacts the temporary token. Upstream errors and response bodies are never included in logs or returned verbatim. Keep production log level at info or stricter; do not enable request-body logging, tracing or credential capture. An in-process limit of three requests per admin/minute complements the shared NGINX POST throttle; no requests are automated. The client bounds token and response size, disables retries and sets network and total request timeouts.

To disable the experiment without changing code, set `APA_TEMPORARY_CONNECTION_ENABLED=false` in Elastic Beanstalk application environment configuration (an approved environment update), or revert the feature PR. When disabled, the UI is hidden and requests are rejected. This is not permanent authentication; remove this exception once supported credentials are available.

## Verification and next steps

Both CI suites use synthetic data; the transport is injectable in service tests, and integration tests stub the service so they never contact APA. Verify role restrictions, host isolation, CSRF, field projection, rejection/error cases and no-store behavior. Before claiming live connectivity, an authorized account holder must perform the test and confirm the result. Do not share screenshots containing real team identifiers/details publicly; report success, a safe error category, or sanitized response shape only.

After a successful test, confirm the actual response contract and assess permitted scope, token lifecycle and limits. Extend to own-team roster mapping only as a separate reviewed change. Keep the manual provider usable and the production token unpersisted until supported credentials are available. Official integration remains open.
