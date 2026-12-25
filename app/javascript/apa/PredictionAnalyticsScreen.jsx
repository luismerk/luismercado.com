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
    {snapshot && <BacktestPanel teams={[]} normalizedHistory={snapshot.history_evidence} coverage={snapshot.coverage} />}
    {snapshot && <details className="apa-card"><summary>Dataset comparison</summary><DatasetBacktestPanel broad={snapshot.history_evidence} focused={snapshot.focused_history_evidence} /></details>}
    <details className="apa-card"><summary>Advanced data diagnostics</summary><HistoryIntegrityPanel /></details>
  </>;
}
