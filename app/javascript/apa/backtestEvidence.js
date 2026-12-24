import { crossSessionEvidence } from "./historyEvidence.js";
import { backtestMatchups } from "./matchupBacktest.js";

// Evaluate only verified roster identities, with a stable perspective order.
export function evaluateSnapshot(teams,normalizedHistory) {
  const players=new Map();
  for(const team of teams) for(const player of team.players || []) {
    if(player.external_id) players.set(player.external_id,player);
  }
  const entries=crossSessionEvidence(teams,[...players.values()],normalizedHistory).entries;
  const histories=entries.sort((a,b)=>String(a.player.external_id).localeCompare(String(b.player.external_id))).map(({history})=>({rows:(history?.scores || []).filter(row=>row.match_external_id && row.match_position!=null && Date.parse(row.starts_at)<Date.now()).sort((a,b)=>String(a.external_id).localeCompare(String(b.external_id)))}));
  const dates=[...new Set(histories.flatMap(h=>h.rows.map(row=>Date.parse(row.starts_at))).filter(Number.isFinite))].sort((a,b)=>a-b);
  if(dates.length<2) return null;
  const splitAt=dates[Math.min(dates.length-1,Math.max(1,Math.floor(dates.length*.8)))];
  return backtestMatchups(histories,{splitAt});
}
