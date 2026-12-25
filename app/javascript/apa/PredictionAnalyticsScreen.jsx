import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import "./compactProjections.css";
import HistoryIntegrityPanel from "./HistoryIntegrityPanel";
import BacktestPanel from "./BacktestPanel";
import PlayerEvidencePanel from "./PlayerEvidencePanel";
import DatasetCoveragePanel from "./DatasetCoveragePanel";
import DatasetBacktestPanel from "./DatasetBacktestPanel";

export default function PredictionAnalyticsScreen() {
  const [snapshot,setSnapshot]=useState(null);
  const [error,setError]=useState("");
  const [dataset,setDataset]=useState("focused");
  useEffect(()=>{
    const abort=new AbortController();
    async function load(){
      try {
        const response=await fetch("/api/prediction-dataset",{credentials:"same-origin",cache:"no-store",signal:abort.signal,headers:{Accept:"application/json"}});
        if(response.status===401) throw new Error("Your session expired. Sign in again.");
        const data=await response.json();
        if(!response.ok) throw new Error(data.error || "Unable to load historical evidence.");
        if(!abort.signal.aborted) setSnapshot(data);
      } catch(e){if(!abort.signal.aborted) setError(e.message);}
    }
    load();
    return ()=>abort.abort();
  },[]);
  return <>
    <header className="apa-lineup-heading">
      <span className="apa-home-eyebrow">Captain’s room / Model evaluation</span>
      <h1>Prediction Analytics</h1>
      <p className="apa-muted">Measure historical prediction accuracy before changing the production model.</p>
      <Link to="/lineups">Back to lineup planner</Link>
    </header>
    {error && <p className="apa-error" role="alert">{error}</p>}
    {!snapshot && !error && <p>Loading historical evidence…</p>}
    {snapshot && <DatasetCoveragePanel broad={snapshot.coverage} focused={snapshot.focused_coverage} />}
    {snapshot && <PlayerEvidencePanel history={snapshot.history_evidence} roster={snapshot.roster} storedPlayers={snapshot.stored_players} />}
    {snapshot && <><section className="apa-card"><label htmlFor="prediction-dataset">Model evaluation dataset</label><select id="prediction-dataset" value={dataset} onChange={event=>setDataset(event.target.value)}><option value="focused">Division-focused (recommended)</option><option value="broad">Broad historical evidence</option></select><p className="apa-muted">Backtests and optimization use the selected dataset. Production predictions are unchanged.</p></section><BacktestPanel key={dataset} dataset={dataset} teams={[]} normalizedHistory={dataset==="focused"?snapshot.focused_history_evidence:snapshot.history_evidence} coverage={dataset==="focused"?snapshot.focused_coverage:snapshot.coverage} /></>}
    {snapshot && <details className="apa-card"><summary>Dataset comparison</summary><DatasetBacktestPanel broad={snapshot.history_evidence} focused={snapshot.focused_history_evidence} /></details>}
    <details className="apa-card"><summary>Advanced data diagnostics</summary><HistoryIntegrityPanel /></details>
  </>;
}
