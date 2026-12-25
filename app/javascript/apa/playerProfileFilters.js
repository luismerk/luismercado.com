export function filterProfileScores(rows,{session="",team="",skill="",opponentSkill=""}={}) {
  return rows.filter(row=>(!session||row.session_name===session)&&(!team||String(row.team_external_id)===team)&&(!skill||String(row.skill_level)===skill)&&(!opponentSkill||String(row.opponent_skill_level)===opponentSkill));
}
