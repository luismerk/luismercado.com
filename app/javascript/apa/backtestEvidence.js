import { crossSessionEvidence } from "./historyEvidence.js";
import { backtestMatchups } from "./matchupBacktest.js";

// Evaluate verified imported player IDs, with a stable perspective order.
export function evaluateSnapshot(teams,normalizedHistory,configurations,frozenCutoff) {
  const players=new Map();
  for(const team of teams) for(const player of team.players || []) {
    if(player.external_id) players.set(player.external_id,player);
  }
  const evidence=crossSessionEvidence(teams,[],normalizedHistory);
  for(const entry of evidence.matchEntries) for(const row of entry.scores || []) {
    if(row.player_external_id && !players.has(row.player_external_id)) players.set(row.player_external_id,{external_id:row.player_external_id});
  }
  const entries=crossSessionEvidence(teams,[...players.values()],normalizedHistory).entries;
  const histories=entries.sort((a,b)=>String(a.player.external_id).localeCompare(String(b.player.external_id))).map(({history})=>({rows:(history?.scores || []).filter(row=>!(Date.parse(row.starts_at)>=Date.now())).sort((a,b)=>String(a.external_id).localeCompare(String(b.external_id)))}));
  const dates=[...new Set(histories.flatMap(h=>h.rows.map(row=>Date.parse(row.starts_at))).filter(Number.isFinite))].sort((a,b)=>a-b);
  if(dates.length<2) return null;
  const splitAt=frozenCutoff??dates[Math.min(dates.length-1,Math.max(1,Math.floor(dates.length*.8)))];
  return {...backtestMatchups(histories,{splitAt,configurations}),playerHistories:histories.filter(h=>h.rows.length).length};
}
