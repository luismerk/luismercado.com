# Pool Tracker changelog

This is the living feature history for the manual pool tracker and its transition from the APA Captain site to a standalone application.

Update this file in every feature PR. Record the user-facing change, related issue or PR, limitations, and release status. Distinguish merged code from verified production deployment. Do not include credentials or private player data.

## Standalone application

| Feature | Reference | Status |
| --- | --- | --- |
| Standalone architecture and staged rollout | #107 | Merged |
| Overview, Play, History, Analytics, Players and Settings navigation shell | #108 | Merged; scaffold |
| Dedicated opt-in development host, layout and React entrypoint | #113 | Merged; production disabled |
| Independent preview authentication and logout | #114 | Merged; production disabled |
| Invitation migration | #103 | Planned |
| Shared owner-scoped match API | #102 | Preview implementation; pending verification |
| Shared match data, dedicated screens and player profiles | #104, #105 | Planned |
| Production activation and APA transition | #102, #106 | Planned |

- Pool Tracker light/dark theme switcher with independent browser preference (preview only).

- Dedicated Play tab: match setup, resume and live scoring; APA combined screen unchanged (preview only).

- Dedicated History and Analytics tabs reuse saved match details, filters, activity and existing statistics (preview only).

- Analytics categories: Overview, Performance, 8-ball, 9-ball, Opponents, Records and Activity; shared filters and existing calculations (preview only).

- Overview dashboard: unfinished sessions, all-time personal statistics, discipline summaries and recent completed sessions (preview only).

- Players: derived profiles, discipline statistics, head-to-head rack records and recent sessions (preview only).

## Existing tracker features

- Manual player selection and open-ended sessions with player changes between racks.
- Fixed even and handicapped races, 8-ball and 9-ball, rack and point scoring.
- APA 9-ball target presets and scoring-unit labels (#86).
- Live scoring, shooting turns and automatic innings, defensive shots, optional scratch tracking, finish reasons and breaker tracking.
- Saved match history, editing and practice-only access.
- Scratch totals distinguish missing data from recorded zero (#79).
- Recent performance chart labels (#85).

## Analytics additions

| Feature | Reference | Status |
| --- | --- | --- |
| 8-ball finish analysis and avoidable losses | #99 | Merged |
| Break advantage and first-break proxy for lag | #101 | Merged |
| Actual lag outcomes independent of first breaker; historical unknowns excluded | #91, #174 | Pending CI and deployment |
| Personal records | #109 | Merged |
| Activity calendar | #110 | Merged |
| Consistency, streaks and session progression | #111 | Merged |
| Rolling rack performance trends (10, 25, 50 racks) | #112 | Merged; per-match trends outstanding |

Production deployment of these changes has not been independently verified in this changelog.

## Outstanding enhancements

- Shared analytics filters and dashboard layout (#87).
- Remaining rolling trends (#88), 9-ball efficiency (#89), opponent dashboard (#92).
- Official versus practice comparison (#96): owner-scoped synchronized 8-ball team/player match counts and win rates beside completed fixed-race practice results; explicit player selection, separate samples and statistics sync timestamp. Official innings and defenses unavailable. Pending CI and deployment.
- Optional advanced shot tracking (#97).
- Scratch automatically ends the current shooter's turn (#98).
- Practice versus competitive match classification (#100).

- Pending production rollout: exact Pool host routing behind POOL_ENABLED=true, existing CloudFront wildcard certificate and distribution; retain APA practice routes until verified.

- Regular scratches advance the shooting turn atomically; positive scratch and defensive counts restricted to current shooter. Terminal 8-ball scratches use finish reason. Pending CI and deployment.

- Pending CI: 9-ball point share, differential, opponent points per rack and points per completed inning, excluding zero-inning racks from inning rates (#89).

- Move standalone Pool Tracker sign-out into the header beside the theme toggle, retaining Rails CSRF-protected DELETE logout.

- Pending CI: rolling completed-match win rate with 5, 10 and 25 match windows; ties count as non-wins, rotating and unfinished sessions excluded (#88).

## Feature parity audit (#131)

- Shared code: setup, live scoring, resume list, history/editing, analytics and filters. Authenticated workflow verification remains pending.
- Settings: expose existing default player name preference in dedicated tab; pending CI.
- Missing: practice-only invitations and activation on Pool host; direct resume from Overview; audit cross-tab workflows and permissions.
- Retain APA Practice until parity and owner approval.

- Pool-wide themed native select styling, including controls outside roster forms, scoped to Pool root (#133); pending CI and visual verification.

- Pool-host practice-only activation, single-use token fragment handling and role restriction under invitation lock (#103, #131). Pending CI; invitation sending and email link migration remain outstanding.

- Administrator-only Pool invitation management linked from Settings; new Pool-issued invitations use Pool activation links. Existing APA delivery remains unchanged. Pending CI and live email verification (#103, #131).

- Overview links directly to individual unfinished matches using Play query parameters; selection resolves only against the signed-in owner's saved matches (#131, #104). Pending CI and visual verification.

- Restore activity-calendar to history navigation with date, discipline, player and opponent filters carried into History (#131). Pending CI and visual verification.

- Pool History respects selected player, including rotating rack participants; APA combined history unchanged (#131). Pending CI and browser verification.

- Player profiles link to individual saved match details and player-filtered History, including completed and unfinished sessions. Owner-scoped data remains authoritative (#105, #131). Pending CI and browser verification.

- Pool-only responsive primary navigation and analytics category grid, visible selected category, wrapping header/history and compact mobile metrics (#131, #133). Pending CI and visual verification.

- Apply Pool's saved light/dark preference on login, activation and invitation management pages; add server-page theme switches using the same localStorage key as the React app (#131). Pending CI and visual verification.

- Overview completed sessions link to individual match details; regression coverage for Pool invitation branding, activation host and role restriction (#131). Live email delivery and authenticated browser parity remain unverified.

- History defaults to all players, preserving visibility of matches between other manually entered players. Closing a deep-linked History match clears its URL match parameter. APA and analytics defaults unchanged (#131).

- APA Practice now presents a link to the standalone Pool Tracker after owner approval. Existing accounts, API routes, invitation links and match data remain intact; separate host login is required.

- Refresh shared APA and Pool dark theme with cool graphite, slate surfaces and blue accents; light theme unchanged.

- Players head-to-head now offers discipline filtering, expandable opponent metrics, recent rack form and filtered history links using existing statistics.

- Refresh shared light theme with cool blue-gray backgrounds, white cards, slate text and blue accents, including system-preference fallback. Dark palette unchanged.

- Add practice/competitive match classification with a practice default for existing records, editable metadata and filters across Overview, Players, History and Analytics.

- Show accessible black 8-ball and yellow-striped 9-ball icons beside match history entries.

- Add opponent-specific rolling rack and completed-match trends and recent W/L indicators to Players, respecting game type and classification filters.

- Add recent 5/10/20-rack form, win-after-win and win-after-loss rates to Analytics and head-to-head details.

- Expand break advantage with innings, discipline-specific comparisons and opponent-specific breakdowns.

- Show dates of discipline-specific personal records and first recorded 8-ball on the break, within selected filters.

- Add monthly activity summaries with active days, sessions, racks, win rates, playing frequency and month-range filtering.

- Add shared race-format filtering and equal-length previous-period KPI comparisons with sample counts and missing-data handling.

- Expand individual match performance charts to all six trend metrics, with selectable session counts and explicit missing-data/sample labels.

- Compare 9-ball rack wins and losses by points, differential, awarded point share and completed-inning efficiency, with sample sizes and denominator explanations. Historical shooting-turn and offensive-only inning rates are unavailable.

- Expand head-to-head rows with current and longest rack streaks plus 9-ball point differential totals and per-rack rates, using each opponent's actual qualifying racks, including rotated player slots.

- Complete dated personal milestones with streak endpoints, daily rack records, weighted completed-match 9-ball points per inning and source-match drill-down. Missing scratch counts interrupt streaks; rotating/in-progress sessions are excluded from match-level records.

- Compact History and Analytics filters into a two-column grid with a narrow-screen fallback, preserving all controls and filter behavior. Pending CI and visual verification.

- Monthly activity lists only months with recorded sessions matching the current filters; the daily calendar remains unchanged.

- Compact two-column New practice match setup, including default name and conditional race controls; single column at narrow widths, no scoring changes (#176). Pending CI and deployment.

- Show new match setup immediately on Play; remove redundant reveal and cancel controls while retaining the actual Start match submission (#176).

- Match APA Captain primary navigation with icons, per-tab light/dark accents, rounded selected states and existing responsive Pool grid. CI and visual verification pending.


## Acceptance evidence — 2026-12-26 (#131)

Automated acceptance evidence on merged PR #407 (Application CI 52013539205 and Runtime CI 52013539221 both passed). This supersedes earlier pending-CI notes for the covered workflows, not production acceptance.

| Scope | Automated evidence | Remaining live acceptance |
| --- | --- | --- |
| Setup, scoring, resume and historical editing | `test/interactive/practice_configuration.test.jsx`, `practice_lifecycle.test.jsx`, `practice_game_edit.test.jsx`, `practice_preferences_resume.test.jsx`; Rails practice match integration tests | Create a designated test session, resume after reload, edit and confirm persistence |
| Finish attribution and scratch rules (#90, #98) | `practice_analytics_navigation.test.jsx`, `practice_game_edit.test.jsx`, `test/integration/apa_practice_matches_test.rb` (terminal scratch and undo) | Confirm displayed attribution, percentages and turn advancement |
| Classification, history and player views (#100, #105) | `practice_history.test.jsx`, `pool_dashboard_edges.test.jsx`, `practice_analytics_navigation.test.jsx` | Verify real saved history, combined filters and player drill-down |
| Preferences, theme and migration (#106) | `practice_preferences_resume.test.jsx`, `navigation_permissions_theme.test.jsx` | Desktop and mobile rendering, persistence, dropdown focus and sizing |
| Ball icons (#152) | `practice_preferences_resume.test.jsx` tests accessible 8-ball/9-ball labels and history | Visual legibility in both themes and viewport sizes |
| Invitations and isolation (#103) | `test/integration/pool_preview_test.rb`, `test/services/apa/invitation_delivery_test.rb` | Authorized live delivery, activation and restricted-account sign-in |

### Manual production acceptance checklist

- [ ] Sign in on Pool host; confirm existing history and default player preference without changing existing records.
- [ ] With explicit approval, use a disposable practice session to exercise 8-ball and 9-ball scoring, scratch turn advancement, terminal scratch, reload/resume, historical edits and cleanup.
- [ ] Verify history filters, classification, analytics denominators, player links and activity navigation.
- [ ] Inspect desktop and narrow mobile layouts in light and dark themes, including dropdowns and ball icons.
- [ ] With an approved recipient, verify invitation delivery, single-use activation and practice-only access. Never include credentials or invitation tokens in evidence.
- [ ] Record deployment/version and actual outcomes; keep #131 open until live checks are complete.

No authenticated production session, live email delivery, or visual browser checks were performed in this audit. No production data or settings were modified.

## Match classification display (#455)

- Show the saved Practice or Competitive classification in the shared History row and match detail summary, including rotating sessions. Legacy unclassified records display Practice, consistent with existing filters. Scoring, race formatting and stored match data are unchanged.
- Regression tests cover both labels, legacy defaults, 8-ball, 9-ball points races and rotating-session history/detail. Pending CI, merge, deployment and authenticated production verification.
