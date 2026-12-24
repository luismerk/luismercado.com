# Open 8-ball lineup planner

The private read-only planner uses owner-scoped synchronized APA rosters (issue #170).

The browser enumerates combinations of five distinct roster records with
integer skill levels from 2 to 7, totaling no more than 23, with at most
two players at skill level 6 or 7. Unknown skill levels are excluded.
A team may have up to eight roster records, so enumeration is bounded
at 56 five-player combinations. Results are sorted by total skill level
descending not by expected wins.

The browser can filter the calculated combinations by temporary availability
and required players. No selections, opponent data, or credentials are saved.
The planner reads the saved league snapshot, shares the dashboard team selection, and makes no live APA requests. Confirm current skill levels, membership, eligibility, and local rules before using
the results. It does not plan short-handed matches, forfeits, repeat players,
tournament eligibility, or match order. No automatic prediction is claimed.

The planner reads `GET /api/league-snapshot`, scoped to the signed-in owner with a no-store cache policy. The legacy saved-team endpoint remains separate for compatibility.

Official rules:
- [Team skill level limit](https://rules.poolplayers.com/general-rules/team-skill-level-limit/)
- [Limited senior skill level players](https://rules.poolplayers.com/general-rules/limited-number-of-senior-skill-level-players-8-ball-and-9-ball/)
- [Open division roster size](https://rules.poolplayers.com/league-structure/league-organization/)

Verification: `node --test test/javascript/apa_lineup_combinations_test.mjs`, `RAILS_ENV=test bin/rails test test/services/apa/lineups_test.rb test/integration/apa_lineups_test.rb`, lint and Vite build.


Unrated roster players use provisional SL3 for planning only, including opponent projections and saved-plan validation. Official assigned or existing handicaps take precedence; confirm with league management. No imported skill or historical result is overwritten. See https://rules.poolplayers.com/general-rules/new-players/.
