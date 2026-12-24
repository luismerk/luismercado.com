import { useState } from "react";

export default function HistoryIntegrityPanel() {
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  async function audit(){
    setLoading(true);setError("");
    try {
      const response=await fetch("/api/history-integrity",{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error || "Audit failed.");
      setData(result);
    } catch(e){setError(e.message);} finally {setLoading(false);}
  }
  const fields=[["players","Stored players"],["team_matches","Stored team matches"],["individual_matches","Individual matches"],["valid_matches","Passed row checks"],["invalid_matches","Failed row checks"],["invalid_scores","Invalid scores"],["invalid_skills","Invalid skill levels"],["invalid_positions","Invalid positions"],["identity_conflicts","Identity conflicts"],["missing_dates","Team matches missing dates"],["imported_team_matches","Imported team matches"],["partial_imports","Imported with other than five results"]];
  return <section className="apa-card">
    <h2>Historical data integrity</h2>
    <p className="apa-muted">Read-only audit of all normalized records in your account. No APA token required.</p>
    <button type="button" disabled={loading} onClick={audit}>{loading?"Auditing…":"Run data integrity audit"}</button>
    {error && <p role="alert">{error}</p>}
    {data && <><table><thead><tr><th>Check</th><th>Count</th></tr></thead><tbody>{fields.map(([key,label])=><tr key={key}><td>{label}</td><td>{data[key]}</td></tr>)}</tbody></table><p className="apa-muted">Failure categories can overlap. Partial imports may include legitimate forfeits. Passing checks does not verify provider accuracy or historical completeness.</p>{data.completeness && <><h3>Import completeness</h3><table><thead><tr><th>Status</th><th>Count</th></tr></thead><tbody>{[["complete","Imported: all five positions"],["partial","Imported: incomplete positions"],["future","Future unscored"],["failed","Import failed"],["awaiting_import","Scored, awaiting import"],["past_unscored","Past, no stored team score"],["unknown_date","Unknown date, no stored score"]].map(([key,label])=><tr key={key}><td>{label}</td><td>{data.completeness.counts[key]}</td></tr>)}</tbody></table><p className="apa-muted">Past unscored matches may be byes, postponed or missing scores. Stored team scores do not establish official finalization.</p><details><summary>Failure reasons</summary>{Object.entries(data.completeness.failures).map(([reason,count])=><p key={reason}>{reason}: {count}</p>)}</details><details><summary>Partial imports (up to 100)</summary><table><thead><tr><th>Match</th><th>Missing positions</th></tr></thead><tbody>{data.completeness.partial_matches.map(match=><tr key={match.id}><td>{match.home} vs {match.away} ({match.id})</td><td>{match.missing_positions.join(", ")}</td></tr>)}</tbody></table></details></>}{data.reconciliation && <><h3>Team score reconciliation</h3><p className="apa-muted">Compares stored team totals with imported individual points. Bonuses, penalties, forfeits or missing results may explain differences; this does not verify official scores.</p><table><thead><tr><th>Check</th><th>Count</th></tr></thead><tbody>{[["matching","Totals match"],["partial_matching","Of matching: incomplete positions"],["missing_team_score","Missing stored team total"],["individual_exceeds","Individual totals exceed team totals"],["team_exceeds","Team totals exceed individual totals"],["mixed_difference","Differences in opposite directions"]].map(([key,label])=><tr key={key}><td>{label}</td><td>{data.reconciliation.counts[key]}</td></tr>)}</tbody></table><details><summary>Discrepancies ({data.reconciliation.discrepancy_count}; up to 100 shown)</summary><table><thead><tr><th>Match</th><th>Team total</th><th>Individual sum</th><th>Missing positions</th></tr></thead><tbody>{data.reconciliation.discrepancies.map(match=><tr key={match.id}><td>{match.home} vs {match.away} ({match.id})</td><td>{match.stored.map(value=>value??"—").join("–")}</td><td>{match.individual.join("–")}</td><td>{match.missing_positions.join(", ") || "None"}</td></tr>)}</tbody></table></details></>}</>}
  </section>;
}
