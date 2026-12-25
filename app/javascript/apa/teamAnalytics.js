export function summarizeResults(rows) {
  const played=rows.length, points=rows.reduce((s,r)=>s+r.points,0), against=rows.reduce((s,r)=>s+r.against,0);
  return {played,points,against,wins:rows.filter(r=>r.outcome==="W").length,losses:rows.filter(r=>r.outcome==="L").length,ties:rows.filter(r=>r.outcome==="T").length,average:played?points/played:null};
}
export function skillBreakdown(evidence,teamId) {
  const rows=Object.values(evidence||{}).flatMap(group=>group.scores||[]).filter(r=>r.team_external_id===teamId && r.match_external_id && Number.isInteger(r.match_position) && r.match_position>=1 && r.match_position<=5 && Number.isInteger(r.skill_level) && r.skill_level>=2 && r.skill_level<=7 && typeof r.won==="boolean" && Number.isInteger(r.points) && r.points>=0 && r.points<=3);
  const unique=[...new Map(rows.map(r=>[r.match_external_id+":"+r.match_position,r])).values()];
  return [2,3,4,5,6,7].map(level=>{
    const matches=unique.filter(r=>r.skill_level===level);
    return {level,played:matches.length,wins:matches.filter(r=>r.won).length,points:matches.reduce((s,r)=>s+r.points,0)};
  }).filter(r=>r.played);
}
