import type { PlanningPlayer, PlayerId } from "../types/apa.ts";
import type { PredictionMatrix } from "./lineupProjection.ts";

interface LineupConstraints<T> {
  unavailable: readonly PlayerId[];
  required: readonly PlayerId[];
  completed: readonly T[];
}
interface Pair {
  playerId: PlayerId;
  opponentId: PlayerId;
}
export interface CompletedPair extends Pair {
  own: number;
  away: number;
}
interface Margin {
  own: number;
  away: number;
  margin: number;
}
type OutlookBest = Margin & { pairs: Pair[] } & ReturnType<typeof summarizeScores>;
type Counter = { total: number; count: number; best: number };
export type LiveOutlook = ReturnType<typeof summarizeScores> &
  Margin & { best: OutlookBest | null; worst: Margin | null; count: number; favored: number };

import { convolveScores, summarizeScores, neutral, matchupSummary } from "./lineupProjection.ts";
import { filterLineups } from "./lineupCombinations.ts";

export function liveOptions<T extends PlanningPlayer>(
  players: readonly T[],
  { unavailable, required, completed }: LineupConstraints<Pick<Pair, "playerId">>,
  opponentId: PlayerId,
  predictions: PredictionMatrix,
) {
  const played = completed.map((row) => row.playerId);
  const legal = filterLineups(
    players,
    unavailable.filter((id) => !played.includes(id)),
    [...new Set([...required, ...played])],
  );
  if (played.length >= 5) {
    return [];
  }
  return players
    .filter((player) => !played.includes(player.id) && legal.some((lineup) => lineup.player_ids.includes(player.id)))
    .map((player) => {
      const prediction = predictions.get(player.id)?.get(opponentId);
      return {
        player,
        prediction,
        completions: legal.filter((lineup) => lineup.player_ids.includes(player.id)).length,
      };
    })
    .sort(
      (a, b) => matchupSummary(b.prediction).own - matchupSummary(a.prediction).own || b.completions - a.completions,
    );
}

export function liveOutlook(
  players: readonly PlanningPlayer[],
  opponents: readonly PlanningPlayer[],
  { unavailable, required, completed, fixed = null }: LineupConstraints<CompletedPair> & { fixed?: Pair | null },
  predictions: PredictionMatrix,
): LiveOutlook | null {
  const played = completed.map((r) => r.playerId);
  const faced = completed.map((r) => r.opponentId);
  const own = completed.reduce((s, r) => s + r.own, 0);
  const away = completed.reduce((s, r) => s + r.away, 0);
  const legal = filterLineups(
    players,
    unavailable.filter((id) => !played.includes(id)),
    [...new Set([...required, ...played, ...(fixed ? [fixed.playerId] : [])])],
  );
  const opposing = filterLineups(opponents, [], [...new Set([...faced, ...(fixed ? [fixed.opponentId] : [])])]);
  const scores = new Float64Array(256);
  let count = 0;
  let totalOwn = 0;
  let totalAway = 0;
  let favored = 0;
  let best: OutlookBest | null = null;
  let worst: Margin | null = null;
  for (const lineup of legal) {
    for (const other of opposing) {
      const ids = lineup.player_ids.filter((id) => !played.includes(id) && id !== fixed?.playerId);
      const rest = other.player_ids.filter((id) => !faced.includes(id) && id !== fixed?.opponentId);
      function visit(
        i: number,
        remaining: PlayerId[],
        pairs: Pair[],
        { own: a, away: b }: Pick<Margin, "own" | "away">,
      ) {
        if (i === ids.length) {
          const distribution = convolveScores(
            pairs.map(
              (pair) => predictions.get(pair.playerId)?.get(pair.opponentId)?.scoreDistribution?.outcomes ?? neutral,
            ),
          );
          const shifted = new Float64Array(256);
          for (let j = 0; j < 256; j++) {
            if (distribution[j]) {
              const k = j + 16 * own + away;
              shifted[k] += distribution[j];
              scores[k] += distribution[j];
            }
          }
          count++;
          totalOwn += a;
          totalAway += b;
          const margin = a - b;
          if (margin > 1e-9) {
            favored++;
          }
          if (!best || margin > best.margin) {
            best = { own: a, away: b, margin, pairs, ...summarizeScores(shifted, 1) };
          }
          if (!worst || margin < worst.margin) {
            worst = { own: a, away: b, margin };
          }
          return;
        }
        remaining.forEach((opponentId, j) => {
          const playerId = ids[i];
          const p = predictions.get(playerId)?.get(opponentId);
          visit(
            i + 1,
            remaining.filter((_, k) => j !== k),
            [...pairs, { playerId, opponentId }],
            { own: a + matchupSummary(p).own, away: b + matchupSummary(p).away },
          );
        });
      }
      const p = fixed ? predictions.get(fixed.playerId)?.get(fixed.opponentId) : null;
      visit(0, rest, fixed ? [fixed] : [], {
        own: own + (fixed ? matchupSummary(p).own : 0),
        away: away + (fixed ? matchupSummary(p).away : 0),
      });
    }
  }
  return count
    ? {
        ...summarizeScores(scores, count),
        own: totalOwn / count,
        away: totalAway / count,
        margin: (totalOwn - totalAway) / count,
        best,
        worst,
        count,
        favored,
      }
    : null;
}

// Conditional expected margins, not a sequential minimax or actual score bounds.
export function firstPutUpOptions<T extends PlanningPlayer & { name: string }, O extends PlanningPlayer>(
  players: readonly T[],
  opponents: readonly O[],
  { unavailable, required, completed }: LineupConstraints<CompletedPair>,
  predictions: PredictionMatrix,
) {
  const played = completed.map((r) => r.playerId);
  const faced = completed.map((r) => r.opponentId);
  if (invalidPutUpHistory({ played, faced, players, opponents, completed })) {
    return [];
  }
  const legal = filterLineups(
    players,
    unavailable.filter((id) => !played.includes(id)),
    [...new Set([...required, ...played])],
  );
  const opposing = filterLineups(opponents, [], faced);
  const base = completed.reduce((sum, r) => sum + r.own - r.away, 0);
  const margins = new Map(
    players.map((p) => [
      p.id,
      new Map(opponents.map((o) => [o.id, matchupSummary(predictions.get(p.id)?.get(o.id)).margin])),
    ]),
  );
  const groups = new Map<PlayerId, Map<PlayerId, Counter>>();
  for (const lineup of legal) {
    for (const other of opposing) {
      const ids = lineup.player_ids.filter((id) => !played.includes(id));
      const rest = other.player_ids.filter((id) => !faced.includes(id));
      function visit(i: number, left: PlayerId[], pairs: [PlayerId, PlayerId][], margin: number) {
        if (i === ids.length) {
          for (const [id, oid] of pairs) {
            const counters = groups.get(id) ?? new Map<PlayerId, Counter>();
            groups.set(id, counters);
            const c = counters.get(oid) ?? { total: 0, count: 0, best: -Infinity };
            counters.set(oid, c);
            c.total += margin;
            c.count++;
            c.best = Math.max(c.best, margin);
          }
          return;
        }
        left.forEach((oid, j) => {
          const pairMargin = margins.get(ids[i])?.get(oid);
          if (pairMargin === undefined) {
            throw new Error("Missing matchup margin.");
          }
          visit(
            i + 1,
            left.filter((_, k) => k !== j),
            [...pairs, [ids[i], oid]],
            margin + pairMargin,
          );
        });
      }
      visit(0, rest, [], base);
    }
  }
  return players
    .flatMap((player) => {
      const group = groups.get(player.id);
      if (!group) {
        return [];
      }
      const counters = [...group]
        .map(([id, c]) => ({
          opponent: opponents.find((o) => o.id === id),
          margin: c.total / c.count,
          best: c.best,
          count: c.count,
        }))
        .sort((a, b) => a.margin - b.margin);
      return [
        {
          player,
          counters,
          worst: counters[0],
          average: counters.reduce((s, c) => s + c.margin, 0) / counters.length,
          upside: Math.max(...counters.map((c) => c.best)),
          completions: legal.filter((l) => l.player_ids.includes(player.id)).length,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.worst.margin - a.worst.margin ||
        b.average - a.average ||
        b.upside - a.upside ||
        b.completions - a.completions ||
        a.player.name.localeCompare(b.player.name),
    );
}

function invalidPutUpHistory({
  played,
  faced,
  players,
  opponents,
  completed,
}: {
  played: PlayerId[];
  faced: PlayerId[];
  players: readonly PlanningPlayer[];
  opponents: readonly PlanningPlayer[];
  completed: readonly CompletedPair[];
}) {
  return (
    played.length >= 5 ||
    new Set(played).size !== played.length ||
    new Set(faced).size !== faced.length ||
    completed.some(
      (r) =>
        !players.some((p) => p.id === r.playerId) ||
        !opponents.some((p) => p.id === r.opponentId) ||
        !["3:0", "2:0", "2:1", "1:2", "0:2", "0:3"].includes(r.own + ":" + r.away),
    )
  );
}
