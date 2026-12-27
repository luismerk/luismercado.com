export const profileSessionKey = row => String(row.session_external_id ?? row.session_name);
export const profileSessionLabel = row => row.session_year && !String(row.session_name).includes(String(row.session_year)) ? `${row.session_name} ${row.session_year}` : row.session_name;

export function filterProfileScores(rows,{session="",team="",skill="",opponentSkill=""}={}) {
  return rows.filter(row=>(!session||profileSessionKey(row)===session)&&(!team||String(row.team_external_id)===team)&&(!skill||String(row.skill_level)===skill)&&(!opponentSkill||String(row.opponent_skill_level)===opponentSkill));
}
