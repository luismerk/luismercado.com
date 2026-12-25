export function drilldownRows(rows,selection) {
  if(!selection)return rows;
  switch(selection.kind){
    case "wins":return rows.filter(row=>row.won===true);
    case "losses":return rows.filter(row=>row.won!==true);
    case "points":return rows.filter(row=>Number.isInteger(row.points));
    case "skill":return rows.filter(row=>row.skill_level===selection.value);
    case "opponentSkill":return rows.filter(row=>row.opponent_skill_level===selection.value);
    case "opponent":return rows.filter(row=>row.opponent_alias_external_id===selection.value);
    default:return rows;
  }
}
