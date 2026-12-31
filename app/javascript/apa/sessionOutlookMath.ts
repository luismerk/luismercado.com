type MatchOutcome = { winProbability: number; lossProbability: number; tieProbability: number };
type RecordOutcome = { wins: number; losses: number; ties: number; probability: number };

export function mostLikelyRecords(matches: readonly MatchOutcome[]): RecordOutcome[] {
  let records = new Map<string, RecordOutcome>([["0:0:0", { wins: 0, losses: 0, ties: 0, probability: 1 }]]);
  for (const match of matches) {
    const next = new Map<string, RecordOutcome>();
    for (const record of records.values()) {
      for (const [result, chance] of [
        ["wins", match.winProbability],
        ["losses", match.lossProbability],
        ["ties", match.tieProbability],
      ] as const) {
        if (chance <= 0) {
          continue;
        }
        const outcome = { ...record, [result]: record[result] + 1, probability: record.probability * chance };
        const key = [outcome.wins, outcome.losses, outcome.ties].join(":");
        outcome.probability += next.get(key)?.probability ?? 0;
        next.set(key, outcome);
      }
    }
    records = next;
  }
  const outcomes = [...records.values()];
  const max = Math.max(...outcomes.map((outcome) => outcome.probability));
  return outcomes.filter((outcome) => Math.abs(outcome.probability - max) <= 1e-12);
}

export function convolvePoints(distribution: readonly number[], next: readonly number[]) {
  const result = Array<number>(distribution.length + next.length - 1).fill(0);
  distribution.forEach((weight, i) => {
    next.forEach((probability, j) => {
      result[i + j] += weight * probability;
    });
  });
  return result;
}

// Score indices are integer outcomes. Keep the lower total when equally likely.
export function modalPoints(distribution: readonly number[]) {
  return distribution.indexOf(Math.max(...distribution));
}
