# Open 8-ball lineup planner

Issue #41 adds a private read-only planner for saved own-team rosters.

The server enumerates combinations of five distinct roster records with
integer skill levels from 2 to 7, totaling no more than 23, with at most
two players at skill level 6 or 7. Unknown skill levels are excluded.
A team may have up to eight roster records, so enumeration is bounded
at 56 five-player combinations. Results are sorted by total skill level
descending and then local player IDs, not by expected wins.

The browser can filter the calculated combinations by temporary availability
and required players. No selections, opponent data, or credentials are saved.
Live APA rosters are not yet integrated into this planner; no manual roster entry is required or offered. The planner uses legacy saved roster skill levels when available, not live APA stats; confirm
current skill levels, membership, eligibility, and local rules before using
the results. It does not plan short-handed matches, forfeits, repeat players,
tournament eligibility, or match order. No automatic prediction is claimed.

The endpoint `GET /api/teams/:team_id/lineups` uses the existing private host,
login session, captain access (practice-only accounts are denied), owner team association and private/no-store cache policy.

Official rules:
- [Team skill level limit](https://rules.poolplayers.com/general-rules/team-skill-level-limit/)
- [Limited senior skill level players](https://rules.poolplayers.com/general-rules/limited-number-of-senior-skill-level-players-8-ball-and-9-ball/)
- [Open division roster size](https://rules.poolplayers.com/league-structure/league-organization/)

Verification: `RAILS_ENV=test bin/rails test test/services/apa/lineups_test.rb test/integration/apa_lineups_test.rb`, lint and Vite build.
