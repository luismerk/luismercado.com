# Practice tracker

The APA dashboard's Practice page is independent of official APA integration, teams and player records. Each signed-in account owns its practice matches. Opponents are manually entered names, with suggestions from that account's earlier matches.

- Choose open-ended, even or handicapped races (independent targets of 1–99 games).
- Count innings and each player's defensive shots. Record the winner to save the game and reset the current counters. Zero innings is allowed.
- Every successful scoring change is persisted. Resume unfinished matches from the overview.
- Fixed races automatically end when a player reaches their target. End an open-ended match after at least one completed game; equal scores produce a tie. Manually finished matches can be reopened.
- Undo restores the previous game to the live counters. Clear any current counters first. Editing prior games or race targets recalculates the result; an edit that would put games after the end of a race is rejected.
- The history and dashboard can be filtered by opponent and date. Counts and rates exclude unfinished games; match rates include completed matches only and treat ties as non-wins. Opponent filters are case-insensitive.
- Per-player adjusted innings are `max(0, innings - that player's defenses)` per game. These are practice metrics, not APA ratings. Defensive effectiveness is intentionally not tracked.

Scoring commands are JSON requests to the existing authenticated APA-only API, with server-side validation, database transactions and a revision check to prevent stale clients from overwriting newer scoring. All references are scoped to the authenticated account.

## Verification and rollout

Run the existing Rails migration/test workflow, frontend lint/build checks, and `node --test test/javascript/practice_statistics_test.js`. The additive migration creates two tables; existing official/legacy records are unchanged. Normal deployment migrations are sufficient; no external integration or new environment variable is required.
