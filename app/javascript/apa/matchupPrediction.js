// Transparent, provisional estimates from imported 8-ball results.
// One observation per official match position and player perspective.
const validSkill = value => Number.isInteger(value) && value >= 2 && value <= 7;
const validPoints = value => Number.isInteger(value) && value >= 0 && value <= 3;
const PRIOR_WEIGHT = 8;

function observations(player, opponent, rows, asOf) {
  const seen = new Set();
  return (rows || []).filter(row => {
    if (!row.external_id || !validSkill(row.skill_level) || !validSkill(row.opponent_skill_level) ||
      row.skill_level !== player.skill_level || typeof row.won !== "boolean") return false;
    if (asOf != null && (!row.starts_at || !Number.isFinite(Date.parse(row.starts_at)) || Date.parse(row.starts_at) >= asOf)) return false;
    const key = row.match_external_id && row.match_position != null
      ? JSON.stringify([row.match_external_id,row.match_position]) : row.external_id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(row => {
    const direct = Boolean(opponent.alias_external_id && row.opponent_alias_external_id === opponent.alias_external_id);
    const sameLevel = row.opponent_skill_level === opponent.skill_level;
    // Mutually exclusive weights: no observation is counted twice.
    return { row, direct: direct && sameLevel, sameLevel, weight: direct && sameLevel ? 2 : sameLevel ? 1 : 0.25 };
  });
}


// Symmetric Dirichlet prior across legal APA 8-ball score pairs.
// Partial or contradictory score records cannot establish a joint outcome.
const SCORE_PAIRS = [[3,0],[2,0],[2,1],[1,2],[0,2],[0,3]];
function scoreDistribution(evidence) {
  const counts = SCORE_PAIRS.map(() => PRIOR_WEIGHT / SCORE_PAIRS.length);
  let sampleSize = 0, evidenceWeight = 0;
  for (const {row,weight} of evidence) {
    const index = SCORE_PAIRS.findIndex(([a,b]) => a === row.points && b === row.opponent_points && (a>b) === row.won);
    if (index < 0) continue;
    counts[index] += weight;
    sampleSize++;
    evidenceWeight += weight;
  }
  const total = counts.reduce((a,b)=>a+b,0);
  const outcomes = SCORE_PAIRS.map(([points,opponentPoints],i)=>({points,opponentPoints,probability:counts[i]/total}));
  return {outcomes,sampleSize,evidenceWeight,
    expectedPoints:outcomes.reduce((s,o)=>s+o.points*o.probability,0),
    expectedOpponentPoints:outcomes.reduce((s,o)=>s+o.opponentPoints*o.probability,0),
    winProbability:outcomes.filter(o=>o.points>o.opponentPoints).reduce((s,o)=>s+o.probability,0)};
}

export function predictMatchup(player, opponent, rows = [], { asOf = null } = {}) {
  if (!validSkill(player?.skill_level) || !validSkill(opponent?.skill_level)) return null;
  if (asOf != null && !Number.isFinite(asOf)) return null;
  const evidence = observations(player, opponent, rows, asOf);
  const weight = evidence.reduce((sum,item) => sum + item.weight,0);
  const wins = evidence.reduce((sum,item) => sum + item.weight * Number(item.row.won),0);
  const points = evidence.filter(item => validPoints(item.row.points));
  const pointWeight = points.reduce((sum,item) => sum + item.weight,0);
  const pointTotal = points.reduce((sum,item) => sum + item.weight * item.row.points,0);
  const conceded = evidence.filter(item => validPoints(item.row.opponent_points));
  const concededWeight = conceded.reduce((sum,item) => sum + item.weight,0);
  const concededTotal = conceded.reduce((sum,item) => sum + item.weight * item.row.opponent_points,0);
  return {
    winProbability: (PRIOR_WEIGHT * 0.5 + wins) / (PRIOR_WEIGHT + weight),
    expectedPoints: (PRIOR_WEIGHT * 1.5 + pointTotal) / (PRIOR_WEIGHT + pointWeight),
    expectedOpponentPoints: (PRIOR_WEIGHT * 1.5 + concededTotal) / (PRIOR_WEIGHT + concededWeight),
    scoreDistribution: scoreDistribution(evidence),
    sampleSize: evidence.length,
    sameLevelMatches: evidence.filter(item => item.sameLevel).length,
    headToHeadMatches: evidence.filter(item => item.direct).length,
    pointsSampleSize: points.length,
    opponentPointsSampleSize: conceded.length,
    evidenceWeight: weight,
    contributingMatches: evidence.map(({row, weight}) => ({...row, weight})),
    // Coverage labels, not calibrated statistical confidence intervals.
    coverage: evidence.length === 0 ? "none" : evidence.filter(item => item.sameLevel).length < 5 ? "limited" : "developing"
  };
}
