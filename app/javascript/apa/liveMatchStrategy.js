import { convolveScores, summarizeScores, neutral, matchupSummary } from "./lineupProjection.js";
import { filterLineups } from "./lineupCombinations.js";

export function liveOptions(players, unavailable, required, completed, opponentId, predictions) {
  const played = completed.map(row=>row.playerId);
  const legal = filterLineups(players, unavailable.filter(id=>!played.includes(id)), [...new Set([...required,...played])]);
  if (played.length>=5) return [];
  return players.filter(player=>!played.includes(player.id) && legal.some(lineup=>lineup.player_ids.includes(player.id))).map(player=>{
    const prediction=predictions.get(player.id)?.get(opponentId);
    return {player,prediction,completions:legal.filter(lineup=>lineup.player_ids.includes(player.id)).length};
  }).sort((a,b)=>matchupSummary(b.prediction).own-matchupSummary(a.prediction).own||b.completions-a.completions);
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
        visit(i+1,remaining.filter((_,k)=>j!==k),[...pairs,{playerId,opponentId}],a+matchupSummary(p).own,b+matchupSummary(p).away);
      });
    }
    const p=fixed?predictions.get(fixed.playerId)?.get(fixed.opponentId):null;
    visit(0,rest,fixed?[fixed]:[],own+(fixed?matchupSummary(p).own:0),away+(fixed?matchupSummary(p).away:0));
  }
  return count?{...summarizeScores(scores,count),own:totalOwn/count,away:totalAway/count,margin:(totalOwn-totalAway)/count,best,worst,count,favored}:null;
}

 // Conditional expected margins, not a sequential minimax or actual score bounds.
export function firstPutUpOptions(players, opponents, unavailable, required, completed, predictions) {
  const played=completed.map(r=>r.playerId), faced=completed.map(r=>r.opponentId);
  if(played.length>=5 || new Set(played).size!==played.length || new Set(faced).size!==faced.length ||
    completed.some(r=>!players.some(p=>p.id===r.playerId)||!opponents.some(p=>p.id===r.opponentId)||!["3:0","2:0","2:1","1:2","0:2","0:3"].includes(r.own+":"+r.away))) return [];
  const legal=filterLineups(players,unavailable.filter(id=>!played.includes(id)),[...new Set([...required,...played])]);
  const opposing=filterLineups(opponents,[],faced);
  const base=completed.reduce((sum,r)=>sum+r.own-r.away,0);
  const margins=new Map(players.map(p=>[p.id,new Map(opponents.map(o=>[o.id,matchupSummary(predictions.get(p.id)?.get(o.id)).margin]))]));
  const groups=new Map();
  for(const lineup of legal) for(const other of opposing){
    const ids=lineup.player_ids.filter(id=>!played.includes(id));
    const rest=other.player_ids.filter(id=>!faced.includes(id));
    function visit(i,left,pairs,margin){
      if(i===ids.length){
        for(const [id,oid] of pairs){
          if(!groups.has(id))groups.set(id,new Map());
          const counters=groups.get(id);
          if(!counters.has(oid))counters.set(oid,{total:0,count:0,best:-Infinity});
          const c=counters.get(oid);c.total+=margin;c.count++;c.best=Math.max(c.best,margin);
        }
        return;
      }
      left.forEach((oid,j)=>visit(i+1,left.filter((_,k)=>k!==j),[...pairs,[ids[i],oid]],margin+margins.get(ids[i]).get(oid)));
    }
    visit(0,rest,[],base);
  }
  return players.flatMap(player=>{
    const group=groups.get(player.id);
    if(!group)return [];
    const counters=[...group].map(([id,c])=>({opponent:opponents.find(o=>o.id===id),margin:c.total/c.count,best:c.best,count:c.count})).sort((a,b)=>a.margin-b.margin);
    return [{player,counters,worst:counters[0],average:counters.reduce((s,c)=>s+c.margin,0)/counters.length,upside:Math.max(...counters.map(c=>c.best)),completions:legal.filter(l=>l.player_ids.includes(player.id)).length}];
  }).sort((a,b)=>b.worst.margin-a.worst.margin||b.average-a.average||b.upside-a.upside||b.completions-a.completions||a.player.name.localeCompare(b.player.name));
}
