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
    {data && <><table><thead><tr><th>Check</th><th>Count</th></tr></thead><tbody>{fields.map(([key,label])=><tr key={key}><td>{label}</td><td>{data[key]}</td></tr>)}</tbody></table><p className="apa-muted">Failure categories can overlap. Partial imports may include legitimate forfeits. Passing checks does not verify provider accuracy or historical completeness.</p></>}
  </section>;
}
