import type { CounterDelta, FinishReason, LiveCounter, PlayerSide, PracticeActionArgs, SavedPracticeMatch } from "../types/practice";
import { nullableSide, counters, scratchCounters, finishLabels, draftIsEmpty } from "./practiceFormHelpers";
import { Counter } from "./Counter";
import { GameEdit } from "./GameEdit";
import { ChangePlayers } from "./ChangePlayers";
import { MatchForm } from "./MatchForm";
import { number, displayName } from "./practicePresentation";
import { FinishReasonModal } from "./FinishReasonModal";
import { TurnElapsed } from "./TurnElapsed";
import { GameElapsedCell } from "./GameElapsedCell";
import { useState } from "react";
import { playerWins, playerPoints, pointCount, scratchHistoryVisibility } from "./practiceStatistics";
import { raceLabel, breakerLabel, winnerLabel, titleFor } from "./practicePresentation";

type MatchDetailProps = {match: SavedPracticeMatch; names: string[]; selfName: string; busy: boolean; mutate: (match: SavedPracticeMatch, ...args: PracticeActionArgs) => Promise<boolean>; onBack: () => void};

export function MatchDetail({ match, names, selfName, busy, mutate, onBack }: MatchDetailProps) {
  const [editing, setEditing] = useState<number | "players" | "match" | null>(null);
  const [confirm, setConfirm] = useState<"" | "undo" | "finish" | "delete">("");
  const [finishWinner, setFinishWinner] = useState<PlayerSide | null>(null);
  const winnerName = finishWinner === "player" ? match.player_name : match.opponent_name;
  const loserName = finishWinner === "player" ? match.opponent_name : match.player_name;
  const { showScratches, showMissingScratchLegend } = scratchHistoryVisibility(match);
  const finishGame = async (reason: FinishReason | null) => {
    if (finishWinner && await action("win", { winner: finishWinner, finish_reason: reason })) setFinishWinner(null);
  };
  const draftEmpty = draftIsEmpty(match);
  const scoringBusy = busy || !match.game_started;
  const shooter = match.current_shooter;
  const showEndTurn = !match.finished && match.game_started && !!shooter;
  const nine = match.game_type === "nine_ball";
  const action = async (...args: PracticeActionArgs) => {
    const type = args[0];
    const success = args.length === 1 ? await mutate(match, args[0], {}) : await mutate(match, ...args);
    if (success && !["count", "point"].includes(type)) setFinishWinner(null);
    return success;
  };
  const adjust = (counter: LiveCounter) => (delta: CounterDelta) => action("count", { counter, delta });
  const adjustPoint = (side: PlayerSide) => (delta: CounterDelta) => action("point", { side, delta });
  const save = async (...args: PracticeActionArgs) => { if (await action(...args)) setEditing(null); };
  return <>
    {!match.finished && match.game_started && <div className="apa-mobile-winner">
        {(["player", "opponent"] as const).map(side => {
          const name = match[`${side}_name`];
          const target = match[`${side}_race_to`];
          const score = match.race_unit === "points" ? playerPoints(match, name) + [...match.point_order].filter(point => point === (side === "player" ? "1" : "2")).length : playerWins(match, name);
          const total = (kind: "defensive_shots" | "scratches") => match[`${side}_${kind}`] + match.games.reduce((sum, game) => sum + (["player", "opponent"] as const).reduce((subtotal, slot) => subtotal + (game[`${slot}_name`].toLowerCase() === name.toLowerCase() ? (game[`${slot}_${kind}`] ?? 0) : 0), 0), 0);
          const hill = target != null && target - score === 1;
          return <div key={side} className="apa-mobile-score" data-side={side}>
            <div className="apa-mobile-score-info"><strong>{displayName(name, selfName)}</strong><small>D:{total("defensive_shots")}{match.track_scratches && ` S:${total("scratches")}`}</small></div>
            <div className="apa-mobile-score-value"><strong>{score}{target != null && `/${target}`}</strong>{hill && <small className="apa-mobile-hill">HILL</small>}</div>
            <button type="button" aria-label={`Mark ${displayName(name, selfName)} winner`} disabled={scoringBusy || !!finishWinner || !!editing || !!confirm} onClick={() => {
              if (nine) void action("win", { winner: side });
              else setFinishWinner(side);
            }}>WIN</button>
          </div>;
        })}
      </div>}
      {showEndTurn && shooter && <>
      <div className="apa-mobile-end-turn" data-shooter={shooter}>
        <button type="button" disabled={scoringBusy || !!finishWinner || !!editing || !!confirm} onClick={() => action("end_turn", { side: shooter })}>
          <span>{`End ${displayName(shooter === "player" ? match.player_name : match.opponent_name, selfName)}'s turn`} <small className="apa-mobile-inning" aria-label={`${match.half_inning ? "Bottom" : "Top"} of inning ${match.innings + 1}`}>{match.half_inning ? "BOT" : "TOP"} {match.innings + 1}</small> <TurnElapsed startedAt={match.current_turn_started_at} /></span>
        </button>
      </div>
    </>}
    <button className="apa-secondary" onClick={onBack} disabled={busy}>← Practice overview</button>
    <section className="apa-card">
      <h2>{displayName(match.player_name, selfName)} vs {displayName(match.opponent_name, selfName)}</h2>
      <p className="apa-muted">{match.played_on} · {raceLabel(match)} · {titleFor(match, selfName)}</p>
      <div className="apa-practice-scoreboard">
        {([[match.player_name, "player", match.player_race_to], [match.opponent_name, "opponent", match.opponent_race_to]] as const).map(([name, side, target]) =>
          <div key={side}><span>{displayName(name, selfName)}</span><strong>{match.race_unit === "points" ? playerPoints(match, name) + pointCount(match.point_order, side === "player" ? "1" : "2") : target == null ? playerWins(match, name) : match.scores[side]}{target != null && <small> / {target}</small>}<small> {match.race_unit === "points" ? "pts" : "racks"}</small></strong>
            {nine && <span className="apa-muted">{playerWins(match, name)} rack wins · {playerPoints(match, name)} saved pts</span>}
            {!match.finished && <button disabled={scoringBusy} onClick={() => nine ? action("win", { winner: side }) : setFinishWinner(side)}>{displayName(name, selfName)} {nine ? "9-ball +2" : "won game"}</button>}</div>)}
      </div>
      {!match.finished && <>
        {!nine && finishWinner && <FinishReasonModal busy={busy} onCancel={() => setFinishWinner(null)}>
          <h3>How did {displayName(winnerName, selfName)} win?</h3>
          <div className="apa-roster-actions">
            <button disabled={busy} onClick={() => finishGame("eight_made")}>{displayName(winnerName, selfName)} made the 8-ball</button>
            <button disabled={busy} onClick={() => finishGame("eight_scratch")}>{displayName(loserName, selfName)} scratched on the 8-ball *</button>
            <button disabled={busy} onClick={() => finishGame("eight_wrong_pocket")}>{displayName(loserName, selfName)} made the 8 in the wrong pocket</button>
            <button disabled={busy} onClick={() => finishGame("eight_early")}>{displayName(loserName, selfName)} accidentally made the 8-ball early</button>
            <button disabled={busy} onClick={() => finishGame("eight_on_break")}>{displayName(winnerName, selfName)} made the 8 on the break ★</button>
            <button disabled={busy} onClick={() => finishGame(null)}>Other / unspecified</button>
            <button disabled={busy} className="apa-secondary" onClick={() => setFinishWinner(null)}>Cancel</button>
          </div>
          {match.track_scratches && <p className="apa-muted">A scratch on the 8 adds one scratch to the losing player automatically. Do not count that final scratch separately.</p>}
        </FinishReasonModal>}
        <h2>Game {match.games.length + 1}</h2>
        {match.can_choose_breaker && !match.games.length && <div className="apa-roster-form"><label>Actual lag winner (optional)<select value={match.lag_winner_name === match.player_name ? "player" : match.lag_winner_name === match.opponent_name ? "opponent" : ""} disabled={busy} onChange={e => action("record_lag", { side: nullableSide(e.target.value) })}><option value="">Unknown / no lag</option><option value="player">{displayName(match.player_name, selfName)}</option><option value="opponent">{displayName(match.opponent_name, selfName)}</option></select></label></div>}
        {match.can_choose_breaker ? <div className="apa-roster-form">
          <label>{match.games.length ? "Choose next breaker" : "Choose first breaker"}<select value={match.breaker || ""} disabled={busy} onChange={e => action("choose_breaker", { breaker: nullableSide(e.target.value) })}>
            <option value="">Not selected</option>
            <option value="player">{displayName(match.player_name, selfName)}</option>
            <option value="opponent">{displayName(match.opponent_name, selfName)}</option>
          </select></label>
          {match.breaker && <p><strong>{breakerLabel(match, selfName)} breaks first.</strong></p>}
        </div> : <p><strong>{match.breaker ? breakerLabel(match, selfName) + " breaks first." : "Breaker not recorded."}</strong></p>}
        {!match.game_started ? <button disabled={busy || !match.breaker} onClick={() => action("start_game")}>Start game</button> : <p role="status"><strong>Game in progress</strong></p>}
        {match.game_started && [...counters, ...scratchCounters].every(key => (match[key] ?? 0) === 0) && !match.point_order && !match.turn_start && <button className="apa-secondary" disabled={busy} onClick={() => action("cancel_game")}>Cancel game start</button>}
        {nine && <>
          <div className="apa-practice-scoreboard">
            {([[match.player_name, "player", "1"], [match.opponent_name, "opponent", "2"]] as const).map(([name, side, digit]) =>
              <Counter key={side} label={displayName(name, selfName) + " regular balls"} count={pointCount(match.point_order, digit)} busy={scoringBusy} max={8 - pointCount(match.point_order, digit === "1" ? "2" : "1")} onAdjust={adjustPoint(side)} />)}
          </div>
          <p className="apa-muted">Each regular ball is 1 point. Record the 9-ball above for 2 points and to finish the rack. Points races finish after the rack; the first player to reach their target wins.</p>
        </>}
        <div className="apa-practice-scoreboard">
          {([[match.player_name, "player"], [match.opponent_name, "opponent"]] as const).map(([name, side]) =>
            <div key={side} style={{ outline: match.current_shooter === side ? "2px solid currentColor" : undefined }}>
              <strong style={{ fontSize: "1rem" }}>{displayName(name, selfName)}</strong>
              <span>{match.current_shooter === side ? "At the table" : match.current_shooter ? "Waiting" : "Not started"}</span>
              <button disabled={scoringBusy || (!!match.current_shooter && match.current_shooter !== side)} onClick={() => action("end_turn", { side })}>Done shooting</button>
            </div>)}
        </div>
        <p aria-live="polite">{!match.game_started ? "Waiting to start" : match.half_inning ? "Half inning completed" : "Full inning boundary"}</p>
        <button className="apa-secondary" disabled={scoringBusy || !match.turn_start || (!match.half_inning && !match.innings)} onClick={() => action("undo_turn")}>Undo last shooting turn</button>
        <Counter label="Innings" count={match.innings} busy={scoringBusy} onAdjust={adjust("innings")} />
        <div className="apa-practice-scoreboard apa-compact-counter-grid">
          <Counter compact label={displayName(match.player_name, selfName) + " defenses"} count={match.player_defensive_shots} busy={scoringBusy} addDisabled={match.current_shooter !== "player"} onAdjust={adjust("player_defensive_shots")} />
          <Counter compact label={displayName(match.opponent_name, selfName) + " defenses"} count={match.opponent_defensive_shots} busy={scoringBusy} addDisabled={match.current_shooter !== "opponent"} onAdjust={adjust("opponent_defensive_shots")} />
        </div>
        {match.track_scratches && <div className="apa-practice-scoreboard apa-compact-counter-grid">
          <Counter compact label={displayName(match.player_name, selfName) + " scratches"} count={match.player_scratches} busy={scoringBusy} addDisabled={match.current_shooter !== "player"} onAdjust={adjust("player_scratches")} />
          <Counter compact label={displayName(match.opponent_name, selfName) + " scratches"} count={match.opponent_scratches} busy={scoringBusy} addDisabled={match.current_shooter !== "opponent"} onAdjust={adjust("opponent_scratches")} />
        </div>}
        <p className="apa-muted">Innings increase automatically after both players finish shooting. Use the inning counter for manual corrections. Every change is saved.</p>
      </>}
      {!match.finished && match.player_race_to == null && <>
        {editing === "players" ? <ChangePlayers match={match} names={names} selfName={selfName} busy={busy || !draftEmpty} onSave={data => save("change_players", data)} onCancel={() => setEditing(null)} /> :
          <button className="apa-secondary" disabled={busy || !draftEmpty} onClick={() => setEditing("players")}>Change players</button>}
      </>}
      <div className="apa-roster-actions">
        {!!match.games.length && <button className="apa-secondary" disabled={busy || !draftEmpty} onClick={() => setConfirm("undo")}>Undo last game</button>}
        {!match.finished && match.player_race_to == null && <button disabled={busy || !draftEmpty || !match.games.length} onClick={() => setConfirm("finish")}>End match</button>}
        {match.manually_finished && <button disabled={busy} onClick={() => action("reopen")}>Reopen match</button>}
      </div>
      {!draftEmpty && <p className="apa-muted">Finish or cancel the current game before undoing or ending a match.</p>}
    </section>
    <section className="apa-card">
      <h2>Game history</h2>
      {!match.games.length ? <p className="apa-muted">No completed games.</p> : <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Practice game history">
        <table className="apa-stat-table"><thead><tr>{["Game", "Players", "Breaker", "Winner", ...(nine ? ["Points P1–P2"] : ["Finish"]), "Innings", "Elapsed", "P1 def.", "P2 def.", ...(showScratches ? ["P1 scr.", "P2 scr."] : []), "Edit"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>
          {match.games.map(game => <tr key={game.id}><th scope="row">{game.game_number}</th><td>{displayName(game.player_name, selfName)} vs {displayName(game.opponent_name, selfName)}</td><td>{breakerLabel(game, selfName)}</td><td>{winnerLabel(game, match, selfName)}{game.finish_reason === "eight_scratch" && <span aria-label=" (opponent scratched on the 8)" title="Opponent scratched on the 8"> *</span>}{game.finish_reason === "eight_on_break" && <span aria-label=" (8 on the break)" title="8 on the break"> ★</span>}</td>{nine ? <td>{pointCount(game.point_order, "1")}–{pointCount(game.point_order, "2")}</td> : <td>{game.finish_reason ? finishLabels[game.finish_reason] || "—" : "—"}</td>}<td>{game.innings}</td><GameElapsedCell game={game} match={match} /><td>{game.player_defensive_shots}</td><td>{game.opponent_defensive_shots}</td>{showScratches && <><td>{game.player_scratches ?? "—"}</td><td>{game.opponent_scratches ?? "—"}</td></>}<td><button className="apa-secondary" aria-label={"Edit game " + game.game_number} disabled={busy} onClick={() => setEditing(game.id)}>Edit</button></td></tr>)}
        </tbody></table></div>}
      {!nine && !!match.games.length && <p className="apa-muted">* Opponent scratched on the 8-ball · ★ 8-ball on the break</p>}
      {!!match.games.length && <p className="apa-muted">Elapsed: recorded playing time when all turns are available; ≈ indicates an estimated interval from match creation or previous game completion, including downtime. — indicates unavailable timing.</p>}
      {showMissingScratchLegend && <p className="apa-muted">— indicates scratch totals were not recorded for that game.</p>}
      {match.games.filter(game => game.id === editing).map(game => <GameEdit key={game.id} game={game} match={match} names={names} selfName={selfName} busy={busy} onSave={data => save("edit_game", data)} onCancel={() => setEditing(null)} />)}
    </section>
    <section className="apa-card">
      <h2>Match settings</h2>
      {editing === "match" ? <MatchForm match={match} names={names} selfName={selfName} busy={busy} onSave={data => save("edit_match", data)} onCancel={() => setEditing(null)} /> :
        <div className="apa-roster-actions"><button className="apa-secondary" disabled={busy} onClick={() => setEditing("match")}>Edit match</button><button className="apa-secondary apa-practice-danger" disabled={busy} onClick={() => setConfirm("delete")}>Delete match</button></div>}
      {confirm && <div role="alert" className="apa-practice-confirm">
        <p>{{ undo: "Restore the last game to live scoring?", finish: "End this open-ended match?", delete: "Permanently delete this match and all its games?" }[confirm]}</p>
        <div className="apa-roster-actions"><button disabled={busy} onClick={async () => { if (await action(confirm)) setConfirm(""); }}>Confirm</button><button className="apa-secondary" disabled={busy} onClick={() => setConfirm("")}>Cancel</button></div>
      </div>}
    </section>
  </>;
}
