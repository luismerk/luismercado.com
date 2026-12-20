# Practice tracker

The APA dashboard's Practice page is independent of official APA integration, teams and player records. Each signed-in account owns its practice matches. Both slots accept manually entered names with suggestions from earlier games. The account owner is represented by the reserved identity Me; set a preferred display name once on the Practice page. The preference is saved to the account and the first slot defaults to that identity. Display-name changes do not alter historical identities.

- Choose 8-ball or 9-ball, and open-ended, even or handicapped races (independent targets of 1–99 racks or points). 8-ball scores racks; 9-ball can score racks or points. Every regular 9-ball object ball counts for one point; recording the rack winner pockets the 9 and awards two points. Early 9s or dead balls can yield fewer than 10 points in a rack.
- A 9-ball points race finishes at the end of the rack in which a target is first reached. If both players reach their targets in that rack, the first to reach their own target wins. Point scoring order is retained and editable to make this decision reproducible. Open-ended 9-ball sessions can end on points or rack wins if the lineup is unchanged. Statistics show 9-ball points for/against and per rack, and the discipline filter separates 8-ball and 9-ball.
- Count innings and each player's defensive shots. Record the winner to save the game and reset the current counters. Zero innings is allowed.
- Change either or both players between games in an open-ended session, never during a fixed race or while a game has recorded counters. Every game snapshots both names. Undo restores the previous game's names and counters. Rotating sessions have individual game results but no individual match winner.
- Every successful scoring change is persisted. Resume unfinished matches from the overview.
- Fixed races automatically end after the rack in which a player reaches their target. End an open-ended match after at least one completed game; equal scores produce a tie. Manually finished matches can be reopened.
- Undo restores the previous game to the live counters. Clear any current counters first. Editing prior games or race targets recalculates the result; an edit that would put games after the end of a race is rejected.
- Choose any recorded player for statistics, including players in games where the account owner did not play. Opponent and date filters use game-level identities; history retains all sessions unless filtered. Mixed sessions count only toward game statistics. Counts and rates exclude unfinished games; match rates include completed matches only and treat ties as non-wins. Opponent filters are case-insensitive.
- Per-player adjusted innings are `max(0, innings - that player's defenses)` per game. These are practice metrics, not APA ratings. Defensive effectiveness is intentionally not tracked.

Scoring commands are JSON requests to the existing authenticated APA-only API, with server-side validation, database transactions and a revision check to prevent stale clients from overwriting newer scoring. All references are scoped to the authenticated account.

## Verification and rollout

Run the existing Rails migration/test workflow, frontend lint/build checks, and `node --test test/javascript/practice_statistics_test.js`. The original migration creates two tables; the player-name migration backfills existing games with their original match opponent and the self identity, and adds an account display-name preference. Existing official/legacy league records are unchanged. Normal deployment migrations are sufficient; no external integration or new environment variable is required.
