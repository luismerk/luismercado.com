import {useState} from "react";
import {liveOptions} from "./liveMatchStrategy";

export default function LiveMatchStrategy({players,opponents,unavailable,required,predictions}) {
  const [completed,setCompleted]=useState([]);
  const [opponentId,setOpponentId]=useState("");
  const [playerId,setPlayerId]=useState("");
  const [score,setScore]=useState("2:1");
  const played=new Set(completed.map(row=>row.playerId));
  const remaining=opponents.filter(other=>!completed.some(row=>row.opponentId===other.id));
  const opponent=remaining.find(other=>String(other.id)===opponentId);
  const options=opponent?liveOptions(players,unavailable,required,completed,opponent.id,predictions):[];
  const chosen=options.find(option=>String(option.player.id)===playerId);
  const used=players.filter(player=>played.has(player.id)).reduce((sum,player)=>sum+player.skill_level,0);
  const own=completed.reduce((sum,row)=>sum+row.own,0),away=completed.reduce((sum,row)=>sum+row.away,0);
  function record(){
    if(!chosen||!opponent||completed.length>=5)return;
    const [own,away]=score.split(":").map(Number);
    setCompleted(rows=>[...rows,{playerId:chosen.player.id,opponentId:opponent.id,own,away}]);
    setOpponentId("");setPlayerId("");
  }
  return <section className="apa-card apa-live-strategy"><h2>Live match-night strategy</h2><p className="apa-muted">Manual practice of match-night decisions. Results are temporary on this page, not official APA scores or saved plans. Bonus points excluded.</p>
    <div className="apa-strategy-metrics"><div><strong>{own} – {away}</strong><span>Team points</span></div><div><strong>{used}/23</strong><span>Skill used · {23-used} left</span></div><div><strong>{completed.length}/5</strong><span>Matches completed</span></div></div>
    {completed.length>0 && <ul className="apa-strategy-pairs">{completed.map(row=><li key={row.playerId}><div><strong>{players.find(p=>p.id===row.playerId)?.name}</strong><span>vs. {opponents.find(p=>p.id===row.opponentId)?.name}</span></div><strong>{row.own}–{row.away}</strong></li>)}</ul>}
    {completed.length<5 && <><label className="apa-live-select">Opponent put-up<select value={opponentId} onChange={e=>{setOpponentId(e.target.value);setPlayerId("");}}><option value="">Choose opponent</option>{remaining.map(other=><option key={other.id} value={other.id}>{other.name} · SL {other.skill_level}</option>)}</select></label>
      {opponent && <><h3>Legal responses</h3>{options.length? <ul className="apa-player-options">{options.map(({player,prediction,completions})=><li key={player.id}><label><input type="radio" name="live-response" checked={String(player.id)===playerId} onChange={()=>setPlayerId(String(player.id))}/></label><div><strong>{player.name} · SL {player.skill_level}</strong><small>{completions} legal full lineups · {prediction?.pointsSampleSize?Math.round(prediction.winProbability*100)+"% estimated win":"No points evidence"}</small></div><strong>{prediction?.pointsSampleSize?prediction.expectedPoints.toFixed(2)+" pts":"—"}</strong></li>)}</ul>:<p>No legal full lineup remains under current availability and must-play settings.</p>}
      {chosen && <div className="apa-strategy-actions"><label className="apa-live-select">Actual match points<select value={score} onChange={e=>setScore(e.target.value)}>{["3:0","2:0","2:1","1:2","0:2","0:3"].map(value=><option key={value} value={value}>{value.replace(":","–")}</option>)}</select></label><button type="button" onClick={record}>Record completed match</button></div>}</>}
    </>}
    {completed.length>0 && <button type="button" className="apa-secondary" onClick={()=>{setCompleted(rows=>rows.slice(0,-1));setOpponentId("");setPlayerId("");}}>Undo last result</button>}
  </section>;
}
