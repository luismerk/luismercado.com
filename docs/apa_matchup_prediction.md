# Provisional APA matchup estimates

The standalone JavaScript engine uses verified player-perspective imported 8-ball scores at the player's current skill level. Same opponent skill observations receive weight 1, direct alias and same skill observations weight 2, other opponent skill observations weight 0.25. Each observation is counted once. An eight-observation neutral prior shrinks win probability toward 50% and both point estimates toward 1.5. Missing points are excluded separately from win evidence; zero is valid.

These are heuristic prior-weighted estimates, not calibrated probabilities. Coverage labels describe evidence availability only. No opponent-side form or recency adjustment yet. No evidence means a neutral prior, not measured performance. An optional numeric asOf timestamp excludes undated and contemporaneous/future observations for backtesting. Before ranking lineups, validate out-of-sample calibration, point error, and the prior/weights against historical data. Do not infer player identity from names. The caller must supply only the selected player's observations, already owner-scoped and identity-resolved.

Run: node --test test/javascript/apa_matchup_prediction_test.mjs
