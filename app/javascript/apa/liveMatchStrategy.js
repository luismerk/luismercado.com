import { convolveScores, summarizeScores, neutral } from "./lineupProjection.js";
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

export function liveOutlook(players, opponents, unavailable, required, completed, predictions, fixed=null) {
  const played=completed.map(r=>r.playerId), faced=completed.map(r=>r.opponentId);
  const own=completed.reduce((s,r)=>s+r.own,0), away=completed.reduce((s,r)=>s+r.away,0);
  const legal=filterLineups(players,unavailable.filter(id=>!played.includes(id)),[...new Set([...required,...played,...(fixed?[fixed.playerId]:[])])]);
  const opposing=filterLineups(opponents,[],[...new Set([...faced,...(fixed?[fixed.opponentId]:[])])]);
  const scores=new Float64Array(256);
  let count=0,totalOwn=0,totalAway=0,best=null,worst=null,favored=0;
  for(const lineup of legal) for(const other of opposing){
    const ids=lineup.player_ids.filter(id=>!played.includes(id)&&id!==fixed?.playerId);
    const rest=other.player_ids.filter(id=>!faced.includes(id)&&id!==fixed?.opponentId);
    function visit(i,remaining,pairs,a,b){
      if(i===ids.length){
        const distribution=convolveScores(pairs.map(pair=>predictions.get(pair.playerId)?.get(pair.opponentId)?.scoreDistribution?.outcomes ?? neutral));
        const shifted=new Float64Array(256);
        for(let j=0;j<256;j++) if(distribution[j]) { const k=j+16*own+away; shifted[k]+=distribution[j]; scores[k]+=distribution[j]; }
        count++;totalOwn+=a;totalAway+=b;
        const margin=a-b;
        if(margin>1e-9)favored++;
        if(!best||margin>best.margin)best={own:a,away:b,margin,pairs,...summarizeScores(shifted,1)};
        if(!worst||margin<worst.margin)worst={own:a,away:b,margin};
        return;
      }
      remaining.forEach((opponentId,j)=>{
        const playerId=ids[i],p=predictions.get(playerId)?.get(opponentId);
        visit(i+1,remaining.filter((_,k)=>j!==k),[...pairs,{playerId,opponentId}],a+(p?.expectedPoints??1.5),b+(p?.expectedOpponentPoints??1.5));
      });
    }
    const p=fixed?predictions.get(fixed.playerId)?.get(fixed.opponentId):null;
    visit(0,rest,fixed?[fixed]:[],own+(fixed?(p?.expectedPoints??1.5):0),away+(fixed?(p?.expectedOpponentPoints??1.5):0));
  }
  return count?{...summarizeScores(scores,count),own:totalOwn/count,away:totalAway/count,margin:(totalOwn-totalAway)/count,best,worst,count,favored}:null;
}
