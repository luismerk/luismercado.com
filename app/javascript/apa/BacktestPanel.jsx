import { useState } from "react";
import { evaluateSnapshot } from "./backtestEvidence";
export default function BacktestPanel({teams,normalizedHistory}) {
  const [result,setResult]=useState(null);
  const [ran,setRan]=useState(false);
  const [error,setError]=useState("");
  function run(){
    try {setResult(evaluateSnapshot(teams,normalizedHistory));setError("");}
    catch(e){setError(e.message);}
    setRan(true);
  }
  const number=n=>n==null?"—":n.toFixed(3);
  return <section className="apa-card apa-strategy-analysis"><h2>Historical prediction validation</h2><p className="apa-muted">Evaluate imported player histories using only earlier matches. The last approximately 20% of distinct match dates form the test period. No production settings change.</p><button type="button" className="apa-secondary" onClick={run}>Run historical backtest</button>{error&&<p role="alert">{error}</p>}{ran&&!result&&!error&&<p>Not enough dated historical evidence.</p>}{result&&<><p>Test cutoff: {new Date(result.splitAt).toLocaleDateString()} · {result.skipped} observations skipped · {result.playerHistories} player histories.</p><details><summary>Excluded observations</summary><dl>{Object.entries(result.exclusions).map(([reason,count])=><div key={reason}><dt>{({missingPosition:"Missing official position",invalidDate:"Invalid date",invalidScore:"Invalid score",invalidSkill:"Invalid skill",duplicate:"Duplicate position"})[reason]}</dt><dd>{count}</dd></div>)}</dl></details>{["validation","test"].map(period=><div key={period}><h3>{period==="validation"?"Validation":"Held-out test"} · {result.models[0][period].count} matches</h3><div className="apa-projection-scroll"><table className="apa-ranking-table"><thead><tr><th>Model</th><th>Brier</th><th>Log loss</th><th>Score log loss</th><th>Points MAE</th><th>Exact score</th></tr></thead><tbody>{result.models.map(({model,[period]:m})=><tr key={model.name}><td>{model.name}</td><td>{number(m.brier)}</td><td>{number(m.logLoss)}</td><td>{number(m.scoreLogLoss)}</td><td>{number(m.pointsMAE)}</td><td>{m.exactScoreAccuracy==null?"—":(100*m.exactScoreAccuracy).toFixed(1)+"%"}</td></tr>)}</tbody></table></div></div>)}<p className="apa-muted">Lower errors are better. Choose candidate settings using validation only; test results are for confirmation. Imported coverage may be incomplete.</p></>}</section>;
}
