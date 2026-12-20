import { useEffect, useRef, useState } from "react";
import { opponentKey, practiceStatistics } from "./practiceStatistics";

const counters = ["innings", "player_defensive_shots", "opponent_defensive_shots"];
const api = "/api/practice-matches";
const number = (value, suffix = "") => value == null ? "—" : value.toFixed(1) + suffix;
const localDate = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const raceLabel = match => match.player_race_to == null ? "Open-ended" : "Race " + match.player_race_to + "–" + match.opponent_race_to;
const winnerLabel = (winner, opponent) => winner === "player" ? "You" : winner === "opponent" ? opponent : winner === "tie" ? "Tie" : "In progress";

async function request(path = api, method = "GET", data, signal) {
  const headers = { Accept: "application/json" };
  if (data) {
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = document.querySelector('meta[name="csrf-token"]')?.content || "";
  }
  const response = await fetch(path, {
    method, headers, credentials: "same-origin", cache: "no-store", signal,
    body: data ? JSON.stringify(data) : undefined
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Unable to save or load practice data. Reload and try again.");
  return body;
}

function MatchForm({ match, opponents, busy, onSave, onCancel }) {
  const [name, setName] = useState(match?.opponent_name || "");
  const [date, setDate] = useState(match?.played_on || localDate());
  const [format, setFormat] = useState(match?.player_race_to == null ? "open" : match.player_race_to === match.opponent_race_to ? "even" : "handicap");
  const [player, setPlayer] = useState(match?.player_race_to ?? 5);
  const [opponent, setOpponent] = useState(match?.opponent_race_to ?? 5);
  function submit(event) {
    event.preventDefault();
    const canonical = opponents.find(item => opponentKey(item) === opponentKey(name)) || name.trim();
    onSave({
      opponent_name: canonical, played_on: date,
      player_race_to: format === "open" ? null : Number(player),
      opponent_race_to: format === "open" ? null : Number(format === "even" ? player : opponent)
    });
  }
  return <form className="apa-roster-form apa-practice-form" onSubmit={submit}>
    <label>Opponent<input required maxLength={80} list="practice-opponents" value={name} onChange={e => setName(e.target.value)} /></label>
    <datalist id="practice-opponents">{opponents.map(item => <option key={item} value={item} />)}</datalist>
    <label>Date<input type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>
    <label>Match format<select value={format} onChange={e => setFormat(e.target.value)}>
      <option value="open">Open-ended</option><option value="even">Even race</option><option value="handicap">Handicapped race</option>
    </select></label>
    {format !== "open" && <label>{format === "even" ? "Race to (both)" : "Your race to"}<input type="number" min="1" max="99" required value={player} onChange={e => setPlayer(e.target.value)} /></label>}
    {format === "handicap" && <label>Opponent race to<input type="number" min="1" max="99" required value={opponent} onChange={e => setOpponent(e.target.value)} /></label>}
    <div className="apa-roster-actions">
      <button disabled={busy || !name.trim()}>{match ? "Save match" : "Start match"}</button>
      {onCancel && <button type="button" className="apa-secondary" onClick={onCancel} disabled={busy}>Cancel</button>}
    </div>
  </form>;
}

function Counter({ label, count, busy, onAdjust }) {
  return <div className="apa-practice-counter">
    <span>{label}</span><strong aria-live="polite">{count}</strong>
    <div><button type="button" className="apa-secondary" aria-label={"Subtract " + label} disabled={busy || count === 0} onClick={() => onAdjust(-1)}>−</button>
      <button type="button" aria-label={"Add " + label} disabled={busy || count >= 10000} onClick={() => onAdjust(1)}>+</button></div>
  </div>;
}

function GameEdit({ game, opponent, busy, onSave, onCancel }) {
  const [values, setValues] = useState(() => Object.fromEntries([...counters, "winner"].map(key => [key, game[key]])));
  return <form onSubmit={e => {
    e.preventDefault();
    onSave({ game_id: game.id, winner: values.winner, ...Object.fromEntries(counters.map(key => [key, Number(values[key])])) });
  }} className="apa-roster-form apa-practice-form">
    <label>Winner<select value={values.winner} onChange={e => setValues(old => ({ ...old, winner: e.target.value }))}>
      <option value="player">You</option><option value="opponent">{opponent}</option>
    </select></label>
    {counters.map((key, i) => <label key={key}>{["Innings", "Your defenses", "Opponent defenses"][i]}<input type="number" required min="0" max="10000" value={values[key]} onChange={e => setValues(old => ({ ...old, [key]: e.target.value }))} /></label>)}
    <div className="apa-roster-actions"><button disabled={busy}>Save game</button><button type="button" className="apa-secondary" onClick={onCancel} disabled={busy}>Cancel</button></div>
  </form>;
}

function MatchDetail({ match, opponents, busy, mutate, onBack }) {
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState("");
  const draftEmpty = counters.every(key => match[key] === 0);
  const action = (type, data = {}) => mutate(match, type, data);
  const adjust = counter => delta => action("count", { counter, delta });
  const save = async (type, data) => { if (await action(type, data)) setEditing(null); };
  return <>
    <button className="apa-secondary" onClick={onBack} disabled={busy}>← Practice overview</button>
    <section className="apa-card">
      <h2>Practice vs {match.opponent_name}</h2>
      <p className="apa-muted">{match.played_on} · {raceLabel(match)} · {match.finished ? (match.winner === "tie" ? "Tied match" : winnerLabel(match.winner, match.opponent_name) + " won") : "In progress"}</p>
      <div className="apa-practice-scoreboard">
        {[["You", "player", match.player_race_to], [match.opponent_name, "opponent", match.opponent_race_to]].map(([name, side, target]) =>
          <div key={side}><span>{name}</span><strong>{match.scores[side]}{target != null && <small> / {target}</small>}</strong>
            {!match.finished && <button disabled={busy} onClick={() => action("win", { winner: side })}>{side === "player" ? "I won game" : "Opponent won game"}</button>}</div>)}
      </div>
      {!match.finished && <>
        <h2>Game {match.games.length + 1}</h2>
        <Counter label="Innings" count={match.innings} busy={busy} onAdjust={adjust("innings")} />
        <div className="apa-practice-scoreboard">
          <Counter label="Your defenses" count={match.player_defensive_shots} busy={busy} onAdjust={adjust("player_defensive_shots")} />
          <Counter label="Opponent defenses" count={match.opponent_defensive_shots} busy={busy} onAdjust={adjust("opponent_defensive_shots")} />
        </div>
        <p className="apa-muted">Count one inning after both players have had a turn. Every change is saved.</p>
      </>}
      <div className="apa-roster-actions">
        {!!match.games.length && <button className="apa-secondary" disabled={busy || !draftEmpty} onClick={() => setConfirm("undo")}>Undo last game</button>}
        {!match.finished && match.player_race_to == null && <button disabled={busy || !draftEmpty || !match.games.length} onClick={() => setConfirm("finish")}>End match</button>}
        {match.manually_finished && <button disabled={busy} onClick={() => action("reopen")}>Reopen match</button>}
      </div>
      {!draftEmpty && <p className="apa-muted">Clear the current counters before undoing or ending a match.</p>}
    </section>
    <section className="apa-card">
      <h2>Game history</h2>
      {!match.games.length ? <p className="apa-muted">No completed games.</p> : <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Practice game history">
        <table className="apa-stat-table"><thead><tr>{["Game", "Winner", "Innings", "Your def.", "Opp. def.", "Edit"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>
          {match.games.map(game => <tr key={game.id}><th scope="row">{game.game_number}</th><td>{winnerLabel(game.winner, match.opponent_name)}</td><td>{game.innings}</td><td>{game.player_defensive_shots}</td><td>{game.opponent_defensive_shots}</td><td><button className="apa-secondary" aria-label={"Edit game " + game.game_number} disabled={busy} onClick={() => setEditing(game.id)}>Edit</button></td></tr>)}
        </tbody></table></div>}
      {match.games.filter(game => game.id === editing).map(game => <GameEdit key={game.id} game={game} opponent={match.opponent_name} busy={busy} onSave={data => save("edit_game", data)} onCancel={() => setEditing(null)} />)}
    </section>
    <section className="apa-card">
      <h2>Match settings</h2>
      {editing === "match" ? <MatchForm match={match} opponents={opponents} busy={busy} onSave={data => save("edit_match", data)} onCancel={() => setEditing(null)} /> :
        <div className="apa-roster-actions"><button className="apa-secondary" disabled={busy} onClick={() => setEditing("match")}>Edit match</button><button className="apa-secondary apa-practice-danger" disabled={busy} onClick={() => setConfirm("delete")}>Delete match</button></div>}
      {confirm && <div role="alert" className="apa-practice-confirm">
        <p>{{ undo: "Restore the last game to live scoring?", finish: "End this open-ended match?", delete: "Permanently delete this match and all its games?" }[confirm]}</p>
        <div className="apa-roster-actions"><button disabled={busy} onClick={async () => { if (await action(confirm)) setConfirm(""); }}>Confirm</button><button className="apa-secondary" disabled={busy} onClick={() => setConfirm("")}>Cancel</button></div>
      </div>}
    </section>
  </>;
}

function Stats({ matches }) {
  const stats = practiceStatistics(matches);
  const metrics = [
    ["Completed matches", stats.matches], ["Match record (W–L–T)", [stats.matchWins, stats.matchLosses, stats.ties].join("–")], ["Match win rate", number(stats.matchWinRate, "%")],
    ["Games played", stats.games], ["Game record (W–L)", stats.wins + "–" + stats.losses], ["Game win rate", number(stats.gameWinRate, "%")],
    ["Total innings", stats.innings], ["Avg. innings", number(stats.averageInnings)], ["Longest win streak", stats.longest],
    ["Avg. innings per win", number(stats.inningsPerWin)], ["Avg. innings per loss", number(stats.inningsPerLoss)], ["Your adjusted innings/game", number(stats.playerAdjusted)],
    ["Opponent adjusted innings/game", number(stats.opponentAdjusted)], ["Your defenses (total / game)", stats.playerDefense + " / " + number(stats.playerDefenseRate)],
    ["Opponent defenses (total / game)", stats.opponentDefense + " / " + number(stats.opponentDefenseRate)]
  ];
  const groups = new Map();
  matches.forEach(match => {
    const key = opponentKey(match.opponent_name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(match);
  });
  const trends = [...matches].filter(match => match.games.length).sort((a, b) => a.played_on.localeCompare(b.played_on) || a.id - b.id).slice(-12);
  const trendRows = trends.map(match => ({ match, stats: practiceStatistics([match]) }));
  const max = Math.max(1, ...trendRows.map(row => row.stats.averageInnings));
  return <>
    <section className="apa-card">
      <h2>Your practice statistics</h2>
      <div className="apa-metrics apa-practice-metrics">{metrics.map(([label, value]) => <div key={label} className="apa-card"><strong>{value}</strong><span>{label}</span></div>)}</div>
      <p className="apa-muted">Completed games only; match win rate includes ties as non-wins. Adjusted innings subtract that player's defenses from each game's innings, with a zero minimum. These are practice metrics, not APA skill ratings.</p>
    </section>
    {!!groups.size && <section className="apa-card">
      <h2>Head-to-head</h2>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Head-to-head results"><table className="apa-stat-table"><thead><tr>{["Opponent", "Matches W–L–T", "Games W–L", "Win %", "Avg. innings"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
        {[...groups.values()].map(rows => {
          const s = practiceStatistics(rows);
          return <tr key={opponentKey(rows[0].opponent_name)}><th scope="row">{rows[0].opponent_name}</th><td>{s.matchWins}–{s.matchLosses}–{s.ties}</td><td>{s.wins}–{s.losses}</td><td>{number(s.gameWinRate, "%")}</td><td>{number(s.averageInnings)}</td></tr>;
        })}
      </tbody></table></div>
    </section>}
    {!!trendRows.length && <section className="apa-card">
      <h2>Recent performance</h2>
      <p className="apa-muted">Last 12 matches with recorded games (oldest to newest).</p>
      {trendRows.map(({ match, stats: s }) => <div className="apa-practice-trend" key={match.id}>
        <span>{match.played_on} · {match.opponent_name}</span>
        <div className="apa-practice-bar"><div style={{ width: s.averageInnings / max * 100 + "%" }} /></div>
        <span>{number(s.averageInnings)} inn/game · {number(s.playerDefenseRate)} def/game</span>
      </div>)}
    </section>}
  </>;
}

export default function PracticeScreen() {
  const [matches, setMatches] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    request(api, "GET", undefined, abort.signal).then(result => {
      setMatches(result.matches);
    }).catch(err => { if (!abort.signal.aborted) setError(err.message); });
    return () => abort.abort();
  }, [reload]);

  async function save(path, method, data) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true); setError("");
    try {
      const result = await request(path, method, data);
      setMatches(prev => {
        const others = prev.filter(item => item.id !== (result.match?.id ?? result.id));
        return (result.match ? [...others, result.match] : others).sort((a, b) => b.played_on.localeCompare(a.played_on) || b.id - a.id);
      });
      setSelected(result.match?.id ?? null);
      return true;
    } catch (err) { setError(err.message); return false; }
    finally { pending.current = false; setBusy(false); }
  }
  const active = matches?.find(match => match.id === selected);
  const opponents = [...new Map((matches || []).map(match => [opponentKey(match.opponent_name), match.opponent_name])).values()].sort((a, b) => a.localeCompare(b));
  const filtered = (matches || []).filter(match => (!filter || opponentKey(match.opponent_name) === filter) && (!from || match.played_on >= from) && (!to || match.played_on <= to));
  return <>
    <h1>Practice Tracker</h1>
    <p className="apa-muted">Your personal 8-ball practice, separate from league results.</p>
    {error && <div role="alert" className="apa-card apa-error">{error}<div className="apa-roster-actions"><button className="apa-secondary" disabled={busy} onClick={() => { setError(""); setReload(n => n + 1); }}>Reload saved data</button></div></div>}
    {matches == null ? (!error && <p>Loading practice matches…</p>) : active ? <MatchDetail key={active.id} match={active} opponents={opponents} busy={busy} mutate={(match, action, data) => save(api + "/" + match.id, "PATCH", { ...data, action, revision: match.revision })} onBack={() => { setSelected(null); setError(""); }} /> : <>
      <section className="apa-card"><h2>New practice match</h2><MatchForm opponents={opponents} busy={busy} onSave={data => save(api, "POST", data)} /></section>
      {matches.some(match => !match.finished) && <section className="apa-card"><h2>Resume match</h2>
        {matches.filter(match => !match.finished).map(match => <div className="apa-practice-history" key={match.id}><span>{match.opponent_name} · {match.scores.player}–{match.scores.opponent}<small>{match.played_on} · {raceLabel(match)}</small></span><button disabled={busy} onClick={() => setSelected(match.id)}>Resume</button></div>)}
      </section>}
      <section className="apa-card apa-roster-form apa-practice-filters">
        <h2>Filter history and statistics</h2>
        <label>Opponent<select value={filter} onChange={e => setFilter(e.target.value)}><option value="">All opponents</option>{opponents.map(name => <option key={name} value={opponentKey(name)}>{name}</option>)}</select></label>
        <div className="apa-history-fields"><label>From<input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} /></label><label>Through<input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></label></div>
        <button className="apa-secondary" onClick={() => { setFilter(""); setFrom(""); setTo(""); }}>Clear filters</button>
      </section>
      <Stats matches={filtered} />
      <section className="apa-card"><h2>Match history</h2>
        {!filtered.length && <p className="apa-muted">No matching practice records yet.</p>}
        {filtered.map(match => <div className="apa-practice-history" key={match.id}><span>{match.opponent_name} · {match.scores.player}–{match.scores.opponent}<small>{match.played_on} · {raceLabel(match)} · {winnerLabel(match.winner, match.opponent_name)}</small></span><button className="apa-secondary" disabled={busy} onClick={() => setSelected(match.id)}>View</button></div>)}
      </section>
    </>}
    <p className="apa-muted" role="status">{busy ? "Saving…" : ""}</p>
  </>;
}
