import { filterLineups } from "./lineupCombinations.js";

export function liveOptions(players, unavailable, required, completed, opponentId, predictions) {
  const played = completed.map(row=>row.playerId);
  const legal = filterLineups(players, unavailable.filter(id=>!played.includes(id)), [...new Set([...required,...played])]);
  if (played.length>=5) return [];
  return players.filter(player=>!played.includes(player.id) && legal.some(lineup=>lineup.player_ids.includes(player.id))).map(player=>{
    const prediction=predictions.get(player.id)?.get(opponentId);
    return {player,prediction,completions:legal.filter(lineup=>lineup.player_ids.includes(player.id)).length};
  }).sort((a,b)=>(b.prediction?.expectedPoints??1.5)-(a.prediction?.expectedPoints??1.5)||b.completions-a.completions);
}
