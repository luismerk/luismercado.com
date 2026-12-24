// All legal opponent lineups and bijective pairings are equally weighted.
// Extremes are of expected scores, not actual outcome bounds.
export function projectLineups(lineups, opponentLineups, predictions, strategy = "margin") {
  if (!opponentLineups.length) return lineups;
  const orders = [];
  function permute(prefix, rest) {
    if (!rest.length) { orders.push(prefix); return; }
    rest.forEach((id,i) => permute([...prefix,id],rest.filter((_,j)=>i!==j)));
  }
  opponentLineups.forEach(lineup => permute([],lineup.player_ids));
  return lineups.map(lineup => {
    let min=Infinity,max=-Infinity,total=0,opponentTotal=0,covered=0,sameLevelCovered=0,bestMargin=-Infinity,worstMargin=Infinity,favorable=0,bestPairing=null;
    for (const order of orders) {
      let score=0, opponentScore=0;
      lineup.player_ids.forEach((id,i) => {
        const p=predictions.get(id)?.get(order[i]);
        score += p?.expectedPoints ?? 1.5;
        opponentScore += p?.expectedOpponentPoints ?? 1.5;
        if (p?.pointsSampleSize > 0) covered++;
        if (p?.contributingMatches?.some(row=>row.weight>=1 && Number.isInteger(row.points) && row.points>=0 && row.points<=3)) sameLevelCovered++;
      });
      opponentTotal+=opponentScore;
      const margin=score-opponentScore;
      if(margin>1e-9) favorable++;
      if(margin>bestMargin){bestMargin=margin;bestPairing={opponentIds:order,score,opponentScore};}
      worstMargin=Math.min(worstMargin,margin);
      min=Math.min(min,score); max=Math.max(max,score); total+=score;
    }
    return {...lineup, projection:{average:total/orders.length,opponentAverage:opponentTotal/orders.length,margin:(total-opponentTotal)/orders.length,bestMargin,worstMargin,favorable,bestPairing,best:max,worst:min,scenarios:orders.length,coverage:covered/(orders.length*5),sameLevelCoverage:sameLevelCovered/(orders.length*5)}};
  }).sort((a,b)=>b.projection[({margin:"margin",upside:"bestMargin",safe:"worstMargin",points:"average"})[strategy] || "margin"]-a.projection[({margin:"margin",upside:"bestMargin",safe:"worstMargin",points:"average"})[strategy] || "margin"] || b.projection.margin-a.projection.margin || b.total_skill-a.total_skill);
}
