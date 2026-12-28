import type { FormEvent, ReactNode } from "react";
import "./practiceEndTurn.css";
import { useInRouterContext } from "react-router-dom";
import { useUrlSelection } from "../pool/useUrlSelection";
import { TurnTiming, gameInterval, timingLabel } from "./TurnTiming";
import type {
  Classification, CounterDelta, FinishReason, GameEditPayload, GameType, LiveCounter,
  PlayerPair, PlayerSide, PracticeActionArgs,
  PracticeFilters, PracticeListResponse, PracticeMatch, PracticeMetadata, PracticePreferenceResponse,
  PracticeSaveResponse, PracticeUpdate, RaceFormat, RaceUnit, SavedPracticeGame, SavedPracticeMatch, ScratchCounter
} from "../types/practice.ts";
import { practiceUpdate } from "../types/practice.ts";
import { useEffect, useId, useRef, useState } from "react";
import { individualMatchTrends, historyMatchesPlayer, SELF, opponentKey, practiceStatistics, participants, playerNames, gameOpponent, playerWins, playerPoints, pointCount, scratchHistoryVisibility } from "./practiceStatistics";

import { raceFormat, comparisonPeriods } from "./practicePeriods";
import { activityDays, activityMonths } from "./practiceActivity";


type PracticeStats = ReturnType<typeof practiceStatistics>;
type PracticeSection = "all" | "play" | "history" | "analytics" | "settings";
type StatsCategory = "all" | "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";
type MatchFormProps = {match?: SavedPracticeMatch; names: string[]; selfName: string; busy: boolean; onSave: (data: PracticeMetadata) => void; onCancel?: () => void};
type PlayerFieldsProps = {first: string; second: string; setFirst: (value: string) => void; setSecond: (value: string) => void; names: string[]; selfName: string; disabled: boolean};
type GameEditProps = {game: SavedPracticeGame; match: SavedPracticeMatch; names: string[]; selfName: string; busy: boolean; onSave: (data: GameEditPayload) => void; onCancel: () => void};
type MatchDetailProps = {match: SavedPracticeMatch; names: string[]; selfName: string; busy: boolean; mutate: (match: SavedPracticeMatch, ...args: PracticeActionArgs) => Promise<boolean>; onBack: () => void};
type ActivityProps = {matches: PracticeMatch[]; statPlayer: string; filter: string; from: string; to: string; onSelect: (from: string, to: string) => void};
type StatsProps = {matches: PracticeMatch[]; statPlayer: string; filter: string; selfName: string; category?: StatsCategory; onOpenMatch: (id: number) => void; busy: boolean};
type PeriodProps = {matches: PracticeMatch[]; player: string; opponent: string; from: string; to: string};
type ScreenProps = {section?: PracticeSection; resumeMatchId?: string | null; initialFilters?: PracticeFilters; onViewHistory?: ((filters: Record<string, string>) => void) | null; onOpenMatch?: ((id: number) => void) | null; onCloseMatch?: (() => void) | null};
type TrendMetric = "winRate" | "innings" | "defenses" | "scratches" | "pointsPerInning";
type TrendRow = {date: string; racks: number; winRate: number | null; scratchRacks?: number; nineRacks?: number} & Partial<Record<Exclude<TrendMetric, "winRate">, number | null>>;

// Select controls emit strings; only accept one of their rendered choices.
const choice = <const T extends string,>(value: string, choices: readonly T[], fallback: T): T => choices.find(item => item === value) ?? fallback;
const sides = ["player", "opponent"] as const;
const disciplineChoices = ["eight_ball", "nine_ball"] as const;
const unitChoices = ["racks", "points"] as const;
const formatChoices = ["open", "even", "handicap"] as const;
const classifications = ["practice", "competitive"] as const;
const nullableSide = (value: string): PlayerSide | null => sides.find(side => side === value) ?? null;
const errorMessage = (error: unknown): string => error instanceof Error ? error.message : String(error);
const counters = ["innings", "player_defensive_shots", "opponent_defensive_shots"] as const;
const scratchCounters = ["player_scratches", "opponent_scratches"] as const;
const finishLabels: Record<FinishReason, string> = { eight_made: "8-ball made properly", eight_scratch: "Scratch on the 8-ball", eight_wrong_pocket: "8-ball in wrong pocket", eight_early: "Accidentally made the 8-ball early", eight_on_break: "8-ball on the break" };
const api = "/api/practice-matches";
const number = (value: number | null | undefined, suffix = "") => value == null ? "—" : value.toFixed(1) + suffix;
const localDate = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const disciplineLabel = (match: Pick<PracticeMatch, "game_type">) => match.game_type === "nine_ball" ? "9-ball" : "8-ball";
const raceLabel = (match: SavedPracticeMatch) => disciplineLabel(match) + " · " + (match.player_race_to == null ? "Open-ended" : "Race " + match.player_race_to + "–" + match.opponent_race_to) + (match.game_type === "nine_ball" ? " (" + match.race_unit + ")" : "");
const resultScore = (match: SavedPracticeMatch) => match.race_unit === "points" ? match.points.player + "–" + match.points.opponent + " pts" : match.scores.player + "–" + match.scores.opponent;
const draftIsEmpty = (match: SavedPracticeMatch) => [...counters, ...scratchCounters].every(key => (match[key] ?? 0) === 0) && !match.point_order && !match.turn_start && !match.game_started;
const displayName = (name: string, selfName: string) => opponentKey(name) === opponentKey(SELF) ? selfName : name;
const breakerLabel = (game: Pick<SavedPracticeGame, "breaker" | "player_name" | "opponent_name">, selfName: string) => game.breaker ? displayName(game.breaker === "player" ? game.player_name : game.opponent_name, selfName) : "—";
const winnerLabel = (game: Pick<SavedPracticeGame, "player_name" | "opponent_name"> & {winner: PlayerSide | null}, match: SavedPracticeMatch, selfName: string) => displayName(playerNames(match, game)[game.winner === "player" ? 0 : 1], selfName);
const matchTitle = (match: PracticeMatch, selfName: string) => participants(match).map(name => displayName(name, selfName)).join(" · ");
const titleFor = (match: SavedPracticeMatch, selfName: string) => !match.finished ? "In progress" : match.mixed_players ? "Session ended" : match.winner === "tie" ? "Tie" : winnerLabel({ ...match.games[0], winner: match.winner }, match, selfName) + " won";
const toNames = (first: string, second: string, names: string[], selfName: string): PlayerPair => {
  const canonical = (value: string) => [SELF, selfName].some(name => opponentKey(name) === opponentKey(value)) ? SELF : names.find(name => opponentKey(name) === opponentKey(value)) || value.trim();
  return { player_name: canonical(first), opponent_name: canonical(second) };
};
const distinct = (first: string, second: string) => first.trim() && second.trim() && opponentKey(first) !== opponentKey(second);

async function request<T extends object>(path = api, method = "GET", data?: PracticeMetadata | PracticeUpdate | PracticePreferenceResponse, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (data) {
    headers["Content-Type"] = "application/json";
    headers["X-CSRF-Token"] = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || "";
  }
  const response = await fetch(path, {
    method, headers, credentials: "same-origin", cache: "no-store", signal,
    body: data ? JSON.stringify(data) : undefined
  });
  // Rails response contracts are typed here; JSON is not schema-validated.
  const body: T & {error?: string} = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Unable to save or load practice data. Reload and try again.");
  return body;
}

function PlayerFields({ first, second, setFirst, setSecond, names, selfName, disabled }: PlayerFieldsProps) {
  const listId = useId();
  return <>
    <label>Player 1<input required maxLength={80} list={listId} value={first} disabled={disabled} onChange={e => setFirst(e.target.value)} /></label>
    <label>Player 2<input required maxLength={80} list={listId} value={second} disabled={disabled} onChange={e => setSecond(e.target.value)} /></label>
    <datalist id={listId}>{names.map(name => <option key={opponentKey(name)} value={displayName(name, selfName)} />)}</datalist>
  </>;
}

export function MatchForm({ match, names, selfName, busy, onSave, onCancel }: MatchFormProps) {
  const [first, setFirst] = useState(displayName(match?.player_name ?? SELF, selfName));
  const [second, setSecond] = useState(match ? displayName(match.opponent_name, selfName) : "");
  const [gameType, setGameType] = useState<GameType>(match?.game_type || "eight_ball");
  const [unit, setUnit] = useState<RaceUnit>(match?.race_unit || "racks");
  const [classification, setClassification] = useState<Classification>(match?.classification || "practice");
  const [trackScratches, setTrackScratches] = useState(match?.track_scratches ?? true);
  const [date, setDate] = useState(match?.played_on || localDate());
  const [format, setFormat] = useState<RaceFormat>(match?.player_race_to == null ? "open" : match.player_race_to === match.opponent_race_to ? "even" : "handicap");
  const [player, setPlayer] = useState<number | string>(match?.player_race_to ?? 5);
  const points = gameType === "nine_ball" && unit === "points";
  const targetUnit = points ? "points" : "racks";
  const apaTargets = [14, 19, 25, 31, 38, 46, 55, 65, 75];
  const resetTargets = (type: GameType, scoring: RaceUnit) => { if (!match) { const target = type === "nine_ball" && scoring === "points" ? 25 : 5; setPlayer(target); setOpponent(target); } };
  const [opponent, setOpponent] = useState<number | string>(match?.opponent_race_to ?? 5);
  const locked = match && ((match.player_race_to != null && match.games.length > 0) || !draftIsEmpty(match));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave({
      ...(locked ? { player_name: match.player_name, opponent_name: match.opponent_name } : toNames(first, second, names, selfName)), played_on: date, ...(gameType === "eight_ball" ? {game_type: gameType, race_unit: "racks"} : {game_type: gameType, race_unit: unit}),
      track_scratches: trackScratches, classification,
      player_race_to: format === "open" ? null : Number(player),
      opponent_race_to: format === "open" ? null : Number(format === "even" ? player : opponent)
    });
  }
  return <form className="apa-roster-form apa-practice-form" onSubmit={submit}>
    <PlayerFields first={first} second={second} setFirst={setFirst} setSecond={setSecond} names={names} selfName={selfName} disabled={Boolean(locked || busy)} />
    <label>Date<input type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>
    <label>Game<select value={gameType} disabled={Boolean(busy || (match && (match.games.length > 0 || !draftIsEmpty(match))))} onChange={e => { const type = choice(e.target.value, disciplineChoices, gameType); setGameType(type); setUnit(type === "nine_ball" ? "points" : "racks"); resetTargets(type, type === "nine_ball" ? "points" : "racks"); }}>
      <option value="eight_ball">8-ball</option><option value="nine_ball">9-ball</option>
    </select></label>
    {gameType === "nine_ball" && <label>Score by<select value={unit} onChange={e => { const scoring = choice(e.target.value, unitChoices, unit); setUnit(scoring); resetTargets(gameType, scoring); }}>
      <option value="points">Points (1 per regular ball, 2 for the 9)</option><option value="racks">Racks won</option>
    </select></label>}
    <label>Classification<select value={classification} disabled={busy} onChange={e => setClassification(choice(e.target.value, classifications, classification))}><option value="practice">Practice</option><option value="competitive">Competitive</option></select></label>
    <label>Track scratches<select value={trackScratches ? "yes" : "no"} disabled={Boolean(busy || (match && !draftIsEmpty(match)))} onChange={e => setTrackScratches(e.target.value === "yes")}><option value="yes">On — both players</option><option value="no">Off</option></select></label>
    <label>Match format<select value={format} onChange={e => setFormat(choice(e.target.value, formatChoices, format))}>
      <option value="open">Open-ended</option><option value="even">Even race</option><option value="handicap">Handicapped race</option>
    </select></label>
    {format !== "open" && <label>{format === "even" ? `${targetUnit} to win (both)` : `Player 1 ${targetUnit} to win`}<input type="number" min="1" max="99" required value={player} onChange={e => setPlayer(e.target.value)} /></label>}
    {format === "handicap" && <label>Player 2 {targetUnit} to win<input type="number" min="1" max="99" required value={opponent} onChange={e => setOpponent(e.target.value)} /></label>}
    {points && format !== "open" && <div className="apa-roster-form">
      <label>{format === "even" ? "APA skill level preset (both)" : "Player 1 APA skill level preset"}<select value={apaTargets.includes(Number(player)) ? String(apaTargets.indexOf(Number(player)) + 1) : ""} onChange={e => { if (e.target.value) setPlayer(apaTargets[Number(e.target.value) - 1]); }}><option value="">Custom target</option>{apaTargets.map((target, i) => <option key={target} value={i + 1}>SL {i + 1} — {target} points</option>)}</select></label>
      {format === "handicap" && <label>Player 2 APA skill level preset<select value={apaTargets.includes(Number(opponent)) ? String(apaTargets.indexOf(Number(opponent)) + 1) : ""} onChange={e => { if (e.target.value) setOpponent(apaTargets[Number(e.target.value) - 1]); }}><option value="">Custom target</option>{apaTargets.map((target, i) => <option key={target} value={i + 1}>SL {i + 1} — {target} points</option>)}</select></label>}
      <p className="apa-muted">You can enter custom targets directly above.</p>
    </div>}
    <div className="apa-roster-actions">
      <button disabled={busy || !distinct(first, second)}>{match ? "Save match" : "Start match"}</button>
      {onCancel && <button type="button" className="apa-secondary" onClick={onCancel} disabled={busy}>Cancel</button>}
    </div>
  </form>;
}

function ChangePlayers({ match, names, selfName, busy, onSave, onCancel }: Omit<MatchFormProps, "match" | "onSave"> & {match: SavedPracticeMatch; onSave: (data: PlayerPair) => void}) {
  const [first, setFirst] = useState(displayName(match.player_name, selfName));
  const [second, setSecond] = useState(displayName(match.opponent_name, selfName));
  return <form className="apa-roster-form apa-practice-form" onSubmit={e => { e.preventDefault(); onSave(toNames(first, second, names, selfName)); }}>
    <PlayerFields first={first} second={second} setFirst={setFirst} setSecond={setSecond} names={names} selfName={selfName} disabled={busy} />
    <p className="apa-muted">Changes apply to the next game. Earlier games keep their players and results.</p>
    <div className="apa-roster-actions"><button disabled={busy || !distinct(first, second)}>Save players</button><button type="button" className="apa-secondary" onClick={onCancel} disabled={busy}>Cancel</button></div>
  </form>;
}

function Counter({ label, count, busy, addDisabled = false, max = 10000, compact = false, onAdjust }: {compact?: boolean; label: string; count: number; busy: boolean; addDisabled?: boolean; max?: number; onAdjust: (delta: CounterDelta) => void}) {
  return <div className={compact ? "apa-practice-counter apa-compact-counter" : "apa-practice-counter"}>
    <span>{label}</span><strong aria-live="polite">{count}</strong>
    <div><button type="button" className="apa-secondary" aria-label={"Subtract " + label} disabled={busy || count === 0} onClick={() => onAdjust(-1)}>−</button>
      <button type="button" aria-label={"Add " + label} disabled={busy || addDisabled || count >= max} onClick={() => onAdjust(1)}>+</button></div>
  </div>;
}

function GameEdit({ game, match, names, selfName, busy, onSave, onCancel }: GameEditProps) {
  const [values, setValues] = useState<Record<LiveCounter, string | number> & {winner: PlayerSide}>(() => ({ innings: game.innings, player_defensive_shots: game.player_defensive_shots, opponent_defensive_shots: game.opponent_defensive_shots, winner: game.winner, player_scratches: game.player_scratches ?? 0, opponent_scratches: game.opponent_scratches ?? 0 }));
  const [scratchRecorded, setScratchRecorded] = useState(game.player_scratches != null && game.opponent_scratches != null);
  const [finishReason, setFinishReason] = useState<FinishReason | "">(game.finish_reason || "");
  const [breaker, setBreaker] = useState<PlayerSide | "">(game.breaker || "");
  const minimum = (key: ScratchCounter) => finishReason === "eight_scratch" && key === (values.winner === "player" ? "opponent_scratches" : "player_scratches") ? 1 : 0;
  const [first, setFirst] = useState(displayName(game.player_name, selfName));
  const [second, setSecond] = useState(displayName(game.opponent_name, selfName));
  const nine = match.game_type === "nine_ball";
  const [order, setOrder] = useState(nine ? game.point_order.slice(0, -2) : "");
  return <form onSubmit={e => {
    e.preventDefault();
    const fields = { game_id: game.id, winner: values.winner, breaker: breaker || null, innings: Number(values.innings), player_defensive_shots: Number(values.player_defensive_shots), opponent_defensive_shots: Number(values.opponent_defensive_shots), player_scratches: scratchRecorded ? Number(values.player_scratches) : null, opponent_scratches: scratchRecorded ? Number(values.opponent_scratches) : null, ...(nine ? { point_order: order } : { finish_reason: finishReason || null }) };
    if (match.player_race_to == null) onSave({...fields, ...toNames(first, second, names, selfName)});
    else onSave(fields);
  }} className="apa-roster-form apa-practice-form">
    <PlayerFields first={first} second={second} setFirst={setFirst} setSecond={setSecond} names={names} selfName={selfName} disabled={match.player_race_to != null || busy} />
    {nine && <div className="apa-roster-form">
      <h3>Regular ball scoring order</h3>
      <p className="apa-muted">Record the one-point balls in order; the selected rack winner receives two additional points for the 9. Tap a recorded ball to switch its player.</p>
      <div className="apa-roster-actions">
        {[...order].map((digit, index) => <button key={index} type="button" className="apa-secondary" disabled={busy} onClick={() => setOrder(old => old.slice(0, index) + (digit === "1" ? "2" : "1") + old.slice(index + 1))}>{digit === "1" ? first : second}</button>)}
      </div>
      <div className="apa-roster-actions">
        <button type="button" disabled={busy || order.length >= 8} onClick={() => setOrder(old => old + "1")}>+1 {first}</button>
        <button type="button" disabled={busy || order.length >= 8} onClick={() => setOrder(old => old + "2")}>+1 {second}</button>
        <button type="button" className="apa-secondary" disabled={busy || !order.length} onClick={() => setOrder(old => old.slice(0, -1))}>Undo last ball</button>
      </div>
      <p>{first}: {pointCount(order, "1") + (values.winner === "player" ? 2 : 0)} pts · {second}: {pointCount(order, "2") + (values.winner === "opponent" ? 2 : 0)} pts</p>
    </div>}
    <label>Breaker<select value={breaker} onChange={e => setBreaker(nullableSide(e.target.value) || "")}><option value="">Not recorded</option><option value="player">{first || "Player 1"}</option><option value="opponent">{second || "Player 2"}</option></select></label>
    <label>Winner<select value={values.winner} onChange={e => setValues(old => ({ ...old, winner: choice(e.target.value, sides, old.winner) }))}>
      <option value="player">{first || "Player 1"}</option><option value="opponent">{second || "Player 2"}</option>
    </select></label>
    {!nine && <label>Finish reason<select value={finishReason} onChange={e => setFinishReason(choice(e.target.value, ["", "eight_made", "eight_scratch", "eight_wrong_pocket", "eight_early", "eight_on_break"], finishReason))}><option value="">Other / unspecified</option>{Object.entries(finishLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
    <label>Scratch totals<select value={scratchRecorded ? "yes" : "no"} onChange={e => setScratchRecorded(e.target.value === "yes")}><option value="yes">Recorded</option><option value="no">Not recorded</option></select></label>
    {scratchRecorded && scratchCounters.map((key, i) => <label key={key}>{[first, second][i]} scratches<input type="number" required min={minimum(key)} max="10000" value={values[key]} onChange={e => setValues(old => ({ ...old, [key]: e.target.value }))} /></label>)}
    {scratchRecorded && finishReason === "eight_scratch" && <p className="apa-muted">The losing player's total must include the final scratch.</p>}
    {counters.map((key, i) => <label key={key}>{["Innings", first + " defenses", second + " defenses"][i]}<input type="number" required min="0" max="10000" value={values[key]} onChange={e => setValues(old => ({ ...old, [key]: e.target.value }))} /></label>)}
    <div className="apa-roster-actions"><button disabled={busy || !distinct(first, second)}>Save game</button><button type="button" className="apa-secondary" onClick={onCancel} disabled={busy}>Cancel</button></div>
  </form>;
}

function FinishReasonModal({ children, onCancel, busy }: { children: ReactNode; onCancel: () => void; busy: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (typeof element.showModal === "function") element.showModal();
    else element.setAttribute("open", "");
    return () => { if (typeof element.close === "function" && element.open) element.close(); };
  }, []);
  return <dialog ref={dialog} className="apa-card apa-finish-dialog" aria-label="Select finish reason" aria-describedby={headingId} onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <div id={headingId}>{children}</div>
  </dialog>;
}

function TurnElapsed({ startedAt }: { startedAt?: string | null }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!startedAt) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  const start = startedAt ? Date.parse(startedAt) : NaN;
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  const elapsed = Number.isFinite(seconds) ? `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}` : "--:--";
  return <small className="apa-mobile-turn-elapsed" aria-label={`Turn elapsed time ${elapsed}`}>{elapsed}</small>;
}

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
      <h2>{match.finished && match.player_race_to == null && participants(match).length > 2 ? matchTitle(match, selfName) : `${displayName(match.player_name, selfName)} vs ${displayName(match.opponent_name, selfName)}`}</h2>
      <p className="apa-muted">{match.played_on} · {raceLabel(match)} · {titleFor(match, selfName)}</p>
      {match.finished ? (
        <div className="apa-practice-scoreboard" aria-label="Session scores">
          {participants(match).map(name => {
            const played = match.games.filter(game => gameOpponent(match, game, name) !== null).length;
            const wins = playerWins(match, name);
            const target = opponentKey(name) === opponentKey(match.player_name) ? match.player_race_to : match.opponent_race_to;
            const rate = played ? Math.round(wins * 100 / played) : null;
            return (
              <div key={opponentKey(name)}>
                <span>{displayName(name, selfName)}</span>
                <strong>{wins}<small> {wins === 1 ? "rack won" : "racks won"}</small></strong>
                <span>{played} {played === 1 ? "rack played" : "racks played"}</span>
                <span>{rate == null ? "—" : rate + "%"} win rate</span>
                {rate != null && <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: rate + "%" }} /></div>}
                {nine && <span className="apa-muted">{playerPoints(match, name)} saved pts</span>}
                {target != null && <span className="apa-muted">Race score: {match.race_unit === "points" ? playerPoints(match, name) : wins} / {target} {match.race_unit === "points" ? "pts" : "racks"}</span>}
              </div>
            );
          })}
        </div>
      ) : (
      <div className="apa-practice-scoreboard">
        {([[match.player_name, "player", match.player_race_to], [match.opponent_name, "opponent", match.opponent_race_to]] as const).map(([name, side, target]) =>
          <div key={side}><span>{displayName(name, selfName)}</span><strong>{match.race_unit === "points" ? playerPoints(match, name) + pointCount(match.point_order, side === "player" ? "1" : "2") : target == null ? playerWins(match, name) : match.scores[side]}{target != null && <small> / {target}</small>}<small> {match.race_unit === "points" ? "pts" : "racks"}</small></strong>
            {nine && <span className="apa-muted">{playerWins(match, name)} rack wins · {playerPoints(match, name)} saved pts</span>}
            {!match.finished && <button disabled={scoringBusy} onClick={() => nine ? action("win", { winner: side }) : setFinishWinner(side)}>{displayName(name, selfName)} {nine ? "9-ball +2" : "won game"}</button>}</div>)}
      </div>
      )}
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
          {match.games.map(game => <tr key={game.id}><th scope="row">{game.game_number}</th><td>{displayName(game.player_name, selfName)} vs {displayName(game.opponent_name, selfName)}</td><td>{breakerLabel(game, selfName)}</td><td>{winnerLabel(game, match, selfName)}{game.finish_reason === "eight_scratch" && <span aria-label=" (opponent scratched on the 8)" title="Opponent scratched on the 8"> *</span>}{game.finish_reason === "eight_on_break" && <span aria-label=" (8 on the break)" title="8 on the break"> ★</span>}</td>{nine ? <td>{pointCount(game.point_order, "1")}–{pointCount(game.point_order, "2")}</td> : <td>{game.finish_reason ? finishLabels[game.finish_reason] || "—" : "—"}</td>}<td>{game.innings}</td><td>{(() => { const turns = (game.turn_durations || []).filter(turn => Number.isFinite(turn.seconds) && turn.seconds >= 0); const complete = turns.length === game.innings * 2 + (game.half_inning ? 1 : 0) + 1 && turns.every((turn, index) => turn.index === index); const elapsed = complete ? turns.reduce((sum, turn) => sum + turn.seconds, 0) : gameInterval(match.games.find(previous => previous.game_number === game.game_number - 1), game, match.created_at); return <span title={complete ? "Sum of recorded turns" : "Estimated interval from match creation or previous game completion; includes downtime"}>{!complete && elapsed !== null ? "≈ " : ""}{timingLabel(elapsed)}</span>; })()}</td><td>{game.player_defensive_shots}</td><td>{game.opponent_defensive_shots}</td>{showScratches && <><td>{game.player_scratches ?? "—"}</td><td>{game.opponent_scratches ?? "—"}</td></>}<td><button className="apa-secondary" aria-label={"Edit game " + game.game_number} disabled={busy} onClick={() => setEditing(game.id)}>Edit</button></td></tr>)}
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

function ActivityCalendar({ matches, statPlayer, filter, from, to, onSelect }: ActivityProps) {
  const end = to || localDate();
  const beginning = new Date(end + "T00:00:00Z");
  beginning.setUTCDate(beginning.getUTCDate() - 181);
  const start = from && from > beginning.toISOString().slice(0, 10) ? from : beginning.toISOString().slice(0, 10);
  const days = activityDays(matches, statPlayer, filter, start, end);
  const [metric, setMetric] = useState<"racks" | "matches">("racks");
  const [selected, setSelected] = useState("");
  const day = days.find(item => item.date === selected);
  const months = activityMonths(days).filter(month => month.matches > 0);
  const max = Math.max(1, ...days.map(item => item[metric]));
  return <section className="apa-card">
    <h2>Practice activity</h2>
    <p className="apa-muted">{start} through {end} · up to 26 weeks · {days.filter(item => item.racks).length} active days</p>
    <label>Activity metric <select value={metric} onChange={e => setMetric(choice(e.target.value, ["racks", "matches"], metric))}><option value="racks">Racks played</option><option value="matches">Sessions with recorded racks</option></select></label>
    <div style={{ overflowX: "auto", padding: "8px 0" }}>
      <div style={{ display: "grid", gridTemplateRows: "repeat(7, 18px)", gridAutoFlow: "column", gridAutoColumns: "18px", gap: "3px", width: "max-content" }}>
        {Array.from({ length: days[0]?.weekday || 0 }, (_, i) => <span key={"blank-" + i} />)}
        {days.map(item => <button type="button" key={item.date} title={item.date + ": " + item[metric] + " " + metric} aria-label={item.date + ": " + item[metric] + " " + metric} aria-pressed={selected === item.date} onClick={() => setSelected(item.date)} style={{ padding: 0, minWidth: 0, minHeight: 0, borderRadius: 3, border: selected === item.date ? "2px solid currentColor" : "1px solid currentColor", background: item[metric] ? "color-mix(in srgb, #16834b " + (25 + 75 * item[metric] / max) + "%, transparent)" : "transparent" }} />)}
      </div>
    </div>
    <p className="apa-muted">Sunday to Saturday, top to bottom. Darker cells indicate more activity. Select a day for details.</p>
    {day && <div><p>{day.date}: {day.racks} racks · {day.matches} sessions · {day.wins} wins</p><button type="button" className="apa-secondary" onClick={() => onSelect(day.date, day.date)}>Filter history to this day</button></div>}
    <h3>Monthly activity</h3>
    <p className="apa-muted">Only months with recorded activity in the visible calendar range are shown, including partial months.</p>
    {months.length === 0 ? <p className="apa-muted">No recorded activity in this date range.</p> : <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Monthly activity"><table className="apa-stat-table"><thead><tr>{["Month", "Active days", "Sessions", "Racks", "Win rate", "Racks/active day", "History"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{months.slice().reverse().map(row => <tr key={row.month}><th scope="row">{row.month}</th><td>{row.activeDays}/{row.days}</td><td>{row.matches}</td><td>{row.racks}</td><td>{number(row.winRate, "%")}</td><td>{number(row.racksPerActiveDay)}</td><td><button type="button" className="apa-secondary" onClick={() => onSelect(row.from, row.to)}>Filter</button></td></tr>)}</tbody></table></div>}
  </section>;
}

export function RollingTrends({ rolling, rollingMatches }: Pick<PracticeStats, "rolling" | "rollingMatches">) {
  const [matchMode, setMatchMode] = useState(false);
  const [matchSize, setMatchSize] = useState(10);
  const [size, setSize] = useState(25);
  const [metric, setMetric] = useState<TrendMetric>("winRate");
  const labels = { winRate: "Rack win rate (%)", innings: "Innings per rack", defenses: "Defenses per rack", scratches: "Scratches per tracked rack", pointsPerInning: "9-ball points per inning" };
  const rows: TrendRow[] = (matchMode ? rollingMatches.find(item => item.size === matchSize) : rolling.find(item => item.size === size))?.rows ?? [];
  const unit = matchMode ? "matches" : "racks";
  const activeMetric = matchMode ? "winRate" : metric;
  const values = rows.map(row => row[activeMetric]);
  const max = activeMetric === "winRate" ? 100 : Math.max(1, ...values.filter(value => value != null));
  const x = (index: number) => 12 + index * 296 / Math.max(1, rows.length - 1);
  const y = (value: number) => 112 - value * 100 / max;
  const last = rows.at(-1);
  return <section className="apa-card">
    <h2>Rolling performance trends</h2>
    <label>Basis <select value={matchMode ? "matches" : "racks"} onChange={e => setMatchMode(e.target.value === "matches")}><option value="racks">Racks</option><option value="matches">Completed matches</option></select></label>
    {matchMode ? <label>Window <select value={matchSize} onChange={e => setMatchSize(Number(e.target.value))}>{[5, 10, 25].map(n => <option key={n} value={n}>{n} matches</option>)}</select></label> : <>
    <label>Window <select value={size} onChange={e => setSize(Number(e.target.value))}>{[10, 25, 50].map(n => <option key={n} value={n}>{n} racks</option>)}</select></label>
    <label>Metric <select value={metric} onChange={e => setMetric(choice(e.target.value, ["winRate", "innings", "defenses", "scratches", "pointsPerInning"], metric))}>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    </>}
    <p><strong>{number(last?.[activeMetric], activeMetric === "winRate" ? "%" : "")}</strong> · {last?.racks || 0} {unit} in latest window{!matchMode && metric === "scratches" && " · " + (last?.scratchRacks || 0) + " tracked"}{!matchMode && metric === "pointsPerInning" && " · " + (last?.nineRacks || 0) + " eligible 9-ball racks"}</p>
    {values.some(value => value != null) ? <svg viewBox="0 0 320 132" width="100%" role="img" aria-label={(matchMode ? "Match win rate" : labels[metric]) + " over the last " + rows.length + " qualifying " + unit}>
      <path d="M12 12 V112 H308" stroke="currentColor" fill="none" opacity=".4" />
      {values.map((value, index) => value != null && <g key={index}>
        {index > 0 && values[index - 1] != null && <line x1={x(index - 1)} y1={y(values[index - 1] ?? 0)} x2={x(index)} y2={y(value)} stroke="currentColor" strokeWidth="2" />}
        <circle cx={x(index)} cy={y(value)} r="2" fill="currentColor"><title>{`${rows[index].date}: ${number(value)} (${rows[index].racks} ${unit})`}</title></circle>
      </g>)}
      <text x="15" y="10" fontSize="9" fill="currentColor">{number(max)}</text><text x="15" y="125" fontSize="9" fill="currentColor">0</text>
    </svg> : <p className="apa-muted">No recorded data for this metric.</p>}
    <p className="apa-muted">Last {rows.length} rolling observations, oldest to newest. {matchMode ? "Early windows use available completed matches. Ties count as non-wins; rotating sessions are excluded." : "Early windows use available racks. Missing scratches are excluded, and points per inning uses only 9-ball racks with positive innings."}</p>
  </section>;
}

export function ConsistencyDetails({ consistency }: Pick<PracticeStats, "consistency">) {
  return <>
    <h3>Recent form</h3>
    <div className="apa-metrics apa-practice-metrics">{consistency.recentForm.map(row => <div className="apa-card" key={row.size}><strong>{number(row.winRate, "%")}</strong><span>Last {row.racks} of {row.size} racks · {row.wins} wins</span></div>)}</div>
    <h3>Momentum and recovery</h3>
    {(["afterWin", "afterLoss"] as const).map(key => {
      const row = consistency.transitions[key];
      const rate = row.racks ? row.wins * 100 / row.racks : null;
      return <div key={key}><p>{key === "afterWin" ? "Win after a win" : "Win after a loss"}: {row.wins}/{row.racks} · {number(rate, "%")}</p>{rate != null && <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: rate + "%" }} /></div>}</div>;
    })}
    <p className="apa-muted">Consecutive qualifying racks in chronological order, including across sessions. These are observed rates, not predictions.</p>
  </>;
}

export function BreakDetails({ stats }: {stats: PracticeStats}) {
  return <section className="apa-card">
    <h2>Break advantage</h2>
    <p className="apa-muted">Breaker recorded in {stats.breakKnown} of {stats.games} racks. Unknown breakers are excluded.</p>
    {stats.breakResults.map(row => <div key={row.label}>
      <p>{row.label}: {row.wins}/{row.games} wins · {number(row.winRate, "%")}</p>
      {row.games > 0 && <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: row.winRate + "%" }} /></div>}
      <p className="apa-muted">Average innings: {number(row.averageInnings)}{row.nineGames > 0 && " · 9-ball: " + number(row.pointsPerRack) + " points/rack (" + row.nineGames + " racks)"}</p>
    </div>)}
    <p>Break advantage: {number(stats.breakAdvantage, " percentage points")}</p>
    {stats.breakByDiscipline.filter(group => group.rows.some(row => row.games)).map(group => <div key={group.gameType}>
      <h3>{group.gameType === "eight_ball" ? "8-ball" : "9-ball"}</h3>
      {group.rows.map(row => <p key={row.label}>{row.label}: {row.wins}/{row.games} · {number(row.winRate, "%")}</p>)}
      <p>Difference: {number(group.rows[0].winRate !== null && group.rows[1].winRate !== null ? group.rows[0].winRate - group.rows[1].winRate : null, " percentage points")}</p>
    </div>)}
    <p>Actual lag wins: {stats.lagWins}/{stats.lagKnown} · {number(stats.lagRate, "%")}</p>
    <p>First break: {stats.firstBreakWins}/{stats.firstBreakKnown} · {number(stats.firstBreakRate, "%")}</p>
    <p className="apa-muted">First-break selection and actual lag outcomes are recorded separately. Winner breaks can affect these observed rates; differences are descriptive, not causal.</p>
  </section>;
}

function IndividualMatchTrends({ matches, player, opponent, selfName }: Pick<PeriodProps, "matches" | "player" | "opponent"> & {selfName: string}) {
  const [metric, setMetric] = useState<"gameWinRate" | "matchWinRate" | "innings" | "defenses" | "scratches" | "points">("gameWinRate");
  const [limit, setLimit] = useState(25);
  const metrics: Record<typeof metric, [string, string, (stats: PracticeStats) => number | null]> = {
    gameWinRate: ["Rack win rate", "%", s => s.gameWinRate],
    matchWinRate: ["Completed match result", "%", s => s.matchWinRate],
    innings: ["Innings per rack", "", s => s.averageInnings],
    defenses: ["Defenses per rack", "", s => s.playerDefenseRate],
    scratches: ["Scratches per tracked rack", "", s => s.playerScratchRate],
    points: ["9-ball points per inning", "", s => s.nineBallEfficiency.pointsPerInning]
  };
  const [label, suffix, valueFor] = metrics[metric];
  const rows = individualMatchTrends(matches, player, opponent).slice(-limit);
  const max = suffix === "%" ? 100 : Math.max(1, ...rows.map(row => valueFor(row.stats) ?? 0));
  return <section className="apa-card">
    <h2>Individual match performance</h2>
    <label>Metric<select value={metric} onChange={e => setMetric(choice(e.target.value, ["gameWinRate", "matchWinRate", "innings", "defenses", "scratches", "points"], metric))}>{Object.entries(metrics).map(([key, item]) => <option key={key} value={key}>{item[0]}</option>)}</select></label>
    <label>Recent sessions<select value={limit} onChange={e => setLimit(Number(e.target.value))}>{[10, 25, 50].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
    <p className="apa-muted">Last {rows.length} qualifying sessions, oldest to newest. {label} uses a shared 0–{number(max, suffix)} scale. In-progress and rotating sessions can contribute rack metrics but not completed match results.</p>
    {!rows.length && <p>No qualifying sessions.</p>}
    {rows.map(({ match, stats: s }) => {
      const value = valueFor(s);
      return <div className="apa-practice-trend" key={match.id}>
        <span>{match.played_on} · {matchTitle(match, selfName)} · {match.finished ? "Completed" : "In progress"}</span>
        {value != null && <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: value / max * 100 + "%" }} /></div>}
        <span>{number(value, suffix)} · {s.wins}–{s.losses} racks · {s.games} recorded{metric === "scratches" ? " · " + s.scratchGames + " tracked" : metric === "points" ? " · " + s.nineBallEfficiency.eligibleRacks + " eligible 9-ball racks" : metric === "matchWinRate" ? " · " + (s.matches ? s.matchWins ? "Win" : s.ties ? "Tie" : "Loss" : "No qualifying completed result") : ""}</span>
      </div>;
    })}
  </section>;
}

function PeriodComparison({ matches, player, opponent, from, to }: PeriodProps) {
  const periods = comparisonPeriods(from, to, localDate());
  if (!periods) return null;
  const statsFor = (period: {from: string; to: string}) => practiceStatistics(matches.filter(match => match.played_on >= period.from && match.played_on <= period.to), player, opponent);
  const current = statsFor(periods.current), previous = statsFor(periods.previous);
  const metrics = [["Rack win rate", "gameWinRate", "%"], ["Match win rate", "matchWinRate", "%"], ["Innings per rack", "averageInnings", ""], ["Scratches per tracked rack", "playerScratchRate", ""]] as const;
  return <section className="apa-card"><h2>Period comparison</h2>
    <p className="apa-muted">{periods.current.from} – {periods.current.to} vs {periods.previous.from} – {periods.previous.to}. Without a start date, compares 30 days.</p>
    <p>{current.games} vs {previous.games} racks · {current.matches} vs {previous.matches} completed matches · {current.scratchGames} vs {previous.scratchGames} scratch-tracked racks</p>
    <div className="apa-stat-table-wrap"><table className="apa-stat-table"><thead><tr>{["Metric", "Current", "Previous", "Change"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{metrics.map(([label, key, suffix]) => {
      const a = current[key], b = previous[key];
      const delta = a == null || b == null ? null : a - b;
      return <tr key={key}><th scope="row">{label}</th><td>{number(a, suffix)}</td><td>{number(b, suffix)}</td><td>{delta !== null && delta > 0 ? "+" : ""}{number(delta, suffix ? " pp" : "")}</td></tr>;
    })}</tbody></table></div>
  </section>;
}

function Stats({ matches, statPlayer, filter, selfName, category = "all", onOpenMatch, busy }: StatsProps) {
  const show = (...categories: StatsCategory[]) => category === "all" || categories.includes(category);
  const stats = practiceStatistics(matches, statPlayer, filter);
  const metrics: [string, string | number][] = [
    ["Completed matches", stats.matches], ["Match record (W–L–T)", [stats.matchWins, stats.matchLosses, stats.ties].join("–")], ["Match win rate", number(stats.matchWinRate, "%")],
    ["Games played", stats.games], ["Game record (W–L)", stats.wins + "–" + stats.losses], ["Game win rate", number(stats.gameWinRate, "%")],
    ["Total innings", stats.innings], ["Avg. innings", number(stats.averageInnings)], ["Longest win streak", stats.longest],
    ["Avg. innings per win", number(stats.inningsPerWin)], ["Avg. innings per loss", number(stats.inningsPerLoss)], ["Player adjusted innings/game", number(stats.playerAdjusted)],
    ["Opponent adjusted innings/game", number(stats.opponentAdjusted)], ["Player defenses (total / game)", stats.playerDefense + " / " + number(stats.playerDefenseRate)],
    ["Opponent defenses (total / game)", stats.opponentDefense + " / " + number(stats.opponentDefenseRate)]
  ];
  if (stats.scratchGames) metrics.push(["Player scratches (total / tracked game)", stats.playerScratches + " / " + number(stats.playerScratchRate)], ["Opponent scratches (total / tracked game)", stats.opponentScratches + " / " + number(stats.opponentScratchRate)]);
  if (stats.nineBallGames) metrics.push(["9-ball points for", stats.pointsFor], ["9-ball points against", stats.pointsAgainst], ["9-ball points / rack", number(stats.pointsPerRack)]);
  if (stats.nineBallGames && show("nine")) {
    const efficiency = stats.nineBallEfficiency;
    metrics.push(["9-ball point differential", efficiency.differential], ["Differential / rack", number(efficiency.differentialPerRack)], ["Point share", number(efficiency.pointShare, "%")], ["Opponent points / rack", number(efficiency.opponentPointsPerRack)], ["Points / completed inning", number(efficiency.pointsPerInning)], ["Opponent points / completed inning", number(efficiency.opponentPointsPerInning)], ["Racks included in inning efficiency", efficiency.eligibleRacks + " / " + stats.nineBallGames]);
  }
  const errorReasons = new Set(["eight_scratch", "eight_wrong_pocket", "eight_early"]);
  const knownLosses = stats.finishBreakdown.reduce((sum, row) => sum + row.losses, 0);
  const ownErrors = stats.finishBreakdown.filter(row => errorReasons.has(row.reason)).reduce((sum, row) => sum + row.losses, 0);
  const finishTrend = [...matches].sort((a, b) => a.played_on.localeCompare(b.played_on) || a.id - b.id)
    .map(match => {
      const result = practiceStatistics([match], statPlayer, filter);
      const known = result.finishBreakdown.reduce((sum, row) => sum + row.losses, 0);
      const errors = result.finishBreakdown.filter(row => errorReasons.has(row.reason)).reduce((sum, row) => sum + row.losses, 0);
      return { match, known, errors };
    }).filter(row => row.known).slice(-12);
  const groups = new Map<string, string>();
  matches.forEach(match => match.games.forEach(game => {
    const rival = gameOpponent(match, game, statPlayer);
    if (rival && (!filter || opponentKey(rival) === opponentKey(filter))) groups.set(opponentKey(rival), rival);
  }));
  return <>
    {show("overview", "eight", "nine") && <section className="apa-card">
      <h2>{displayName(statPlayer, selfName)} practice statistics</h2>
      <div className="apa-metrics apa-practice-metrics">{metrics.map(([label, value]) => <div key={label} className="apa-card"><strong>{value}</strong><span>{label}</span></div>)}</div>
      {!!stats.games && <p className="apa-muted">Scratch totals recorded in {stats.scratchGames} of {stats.games} games.</p>}
      {!!stats.finishKnown && <><h3>8-ball finish results</h3><div className="apa-stat-table-wrap"><table className="apa-stat-table"><thead><tr><th scope="col">Finish</th><th scope="col">Wins</th><th scope="col">Losses</th></tr></thead><tbody>{stats.finishBreakdown.map(row => <tr key={row.reason}><th scope="row">{finishLabels[row.reason]}</th><td>{row.wins}</td><td>{row.losses}</td></tr>)}</tbody></table></div><p className="apa-muted">Finish reasons recorded in {stats.finishKnown} of {stats.eightBallGames} 8-ball games.</p></>}
      <p className="apa-muted">Completed games for the selected player only. Match win rate excludes rotating sessions and includes ties as non-wins. Adjusted innings subtract that player's defenses from each game's innings, with a zero minimum. These are practice metrics, not APA skill ratings.</p>
    </section>}
    {show("nine") && !!stats.nineBallGames && <section className="apa-card">
      <h2>9-ball efficiency by rack outcome</h2>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label="9-ball efficiency by rack outcome"><table className="apa-stat-table"><thead><tr><th scope="col">Metric</th>{stats.nineBallByOutcome.map(row => <th key={row.label} scope="col">{row.label}</th>)}</tr></thead><tbody>
        {([["Recorded racks", "racks", ""], ["Points per rack", "pointsPerRack", ""], ["Point differential per rack", "differentialPerRack", ""], ["Share of awarded points", "pointShare", "%"], ["Points per completed inning", "pointsPerInning", ""], ["Racks eligible for inning rate", "eligibleRacks", ""]] as const).map(([label, key, suffix]) => <tr key={key}><th scope="row">{label}</th>{stats.nineBallByOutcome.map(row => <td key={row.label}>{number(row[key], suffix)}</td>)}</tr>)}
      </tbody></table></div>
      <p className="apa-muted">Completed racks only. Point share divides points earned by points awarded to either player; dead balls are excluded. Inning efficiency divides points in positive-inning racks by their total completed innings. Shooting-turn and offensive-only inning rates are unavailable because historical turns and defensive innings are not separately recorded.</p>
    </section>}
    {show("records") && !!stats.games && <section className="apa-card">
      <h2>Personal records</h2>
      <p className="apa-muted">Best results within the selected filters. Missing scratch counts interrupt scratch-free streaks.</p>
      <div className="apa-metrics apa-practice-metrics">{([
        ["Longest rack win streak", stats.longest],
        ["Longest match win streak", stats.records.longestMatchStreak],
        ["Fewest innings in an 8-ball win", stats.records.fewestWinningInnings],
        ["Most 9-ball points in a rack", stats.records.mostPoints],
        ["Best 9-ball points per inning", number(stats.records.bestPointsPerInning)],
        ["Best match 9-ball points per inning", number(stats.records.bestMatchPointsPerInning)],
        ["Longest scratch-free rack streak", stats.records.longestScratchFree],
        ["Most racks in one day", stats.records.mostRacksPerDay],
        ["Recorded 8-balls on the break", stats.records.eightOnBreak]
      ] as const).map(([label, value]) => <div key={label} className="apa-card"><strong>{value ?? "—"}</strong><span>{label}</span></div>)}</div>
      <h3>Record dates</h3>
       {!stats.milestones.length && <p className="apa-muted">No qualifying discipline records yet.</p>}
       {stats.milestones.map(row => <div key={row.label} className="apa-card"><strong>{row.label}</strong><p>{row.label === "First recorded 8-ball on the break" ? row.date : number(row.value) + " · " + row.date}</p><button type="button" className="apa-secondary" disabled={busy} onClick={() => onOpenMatch(row.matchId)}>View source match</button></div>)}
       <p className="apa-muted">Record dates show when the best result was first achieved within the selected filters. Daily totals link to the last qualifying rack’s match on that day. Match efficiency uses finished non-rotating 9-ball matches and only positive-inning racks. Match streaks exclude rotating sessions.</p>
    </section>}
    {show("performance") && !!stats.games && <section className="apa-card">
      <h2>Consistency and streaks</h2>
      <p className="apa-muted">Last {stats.consistency.recentResults.length} qualifying racks, oldest to newest.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(28px, 1fr))", gap: 4 }}>
        {stats.consistency.recentResults.map((result, index) => <span key={index} aria-label={"Rack " + (index + 1) + ": " + (result === "W" ? "Win" : "Loss")} style={{ textAlign: "center", padding: 4, borderRadius: 4, border: "1px solid currentColor", background: result === "W" ? "rgba(22, 131, 75, .2)" : "rgba(190, 55, 55, .2)" }}>{result}</span>)}
      </div>
      <div className="apa-metrics apa-practice-metrics">{([
        ["Current streak", Math.abs(stats.consistency.currentStreak) + (stats.consistency.currentStreak > 0 ? " W" : " L")],
        ["Longest win streak", stats.longest],
        ["Longest loss streak", stats.consistency.longestLossStreak]
      ] as const).map(([label, value]) => <div key={label} className="apa-card"><strong>{value}</strong><span>{label}</span></div>)}</div>
      <ConsistencyDetails consistency={stats.consistency} />
       <h3>Session progression</h3>
      <p className="apa-muted">First versus last half of qualifying racks in {stats.consistency.progression.sessions} finished sessions. Single-rack sessions and odd middle racks are excluded.</p>
      {(["early", "late"] as const).map(key => {
        const row = stats.consistency.progression[key];
        const rate = row.racks ? row.wins * 100 / row.racks : null;
        return <div key={key}><p>{key === "early" ? "Early session" : "Late session"}: {row.wins}/{row.racks} wins · {number(rate, "%")}</p>{rate != null && <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: rate + "%" }} /></div>}</div>;
      })}
    </section>}
    {show("performance") && !!stats.games && <RollingTrends rolling={stats.rolling} rollingMatches={stats.rollingMatches} />}
    {show("eight") && !!stats.finishKnown && <section className="apa-card">
      <h2>8-ball finish analysis</h2>
      <p className="apa-muted">Wins and losses by recorded finish reason. Each bar shows its share of known finishes.</p>
      {stats.finishBreakdown.map(row => <div key={row.reason}>
        <p>{finishLabels[row.reason]} · {row.wins} wins / {row.losses} losses ({number((row.wins + row.losses) * 100 / stats.finishKnown, "%")})</p>
        <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: (row.wins + row.losses) * 100 / stats.finishKnown + "%" }} /></div>
      </div>)}
      <h3>Losses from own 8-ball errors</h3>
      <p>{ownErrors} of {knownLosses} losses with known finish reasons ({knownLosses ? number(ownErrors * 100 / knownLosses, "%") : "—"})</p>
      <p className="apa-muted">Includes scratches on the 8-ball, wrong pocket and early 8-ball. Unknown finishes are excluded from percentages.</p>
      {!!finishTrend.length && <><h3>Recent avoidable loss rate</h3><p className="apa-muted">Last 12 matches with known loss reasons, oldest to newest. Bars use a 0–100% scale.</p>
        {finishTrend.map(({ match, known, errors }) => <div className="apa-practice-trend" key={match.id}>
          <span>{match.played_on} · {matchTitle(match, selfName)}</span>
          <div className="apa-practice-bar" aria-hidden="true"><div style={{ width: errors * 100 / known + "%" }} /></div>
          <span>{errors}/{known} · {number(errors * 100 / known, "%")}</span>
        </div>)}</>}
    </section>}
    {show("eight", "nine", "performance") && !!stats.games && <BreakDetails stats={stats} />}
    {show("opponents") && !!groups.size && <section className="apa-card">
      <h2>Head-to-head</h2>
      <p className="apa-muted">Rack streaks follow the selected filters in chronological order against each opponent; unrelated racks are skipped. 9-ball point differential is points earned minus points conceded, with no rate for opponents without 9-ball racks.</p>
      <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Head-to-head results"><table className="apa-stat-table"><thead><tr>{["Opponent", "Matches W–L–T", "Games W–L", "Win %", "Avg. innings", "Current rack streak", "Longest rack W streak", "Longest rack L streak", "9-ball racks", "9-ball point differential", "9-ball differential / rack"].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
        {[...groups.values()].map(rival => {
          const s = practiceStatistics(matches, statPlayer, rival);
          return <tr key={opponentKey(rival)}><th scope="row">{displayName(rival, selfName)}</th><td>{s.matchWins}–{s.matchLosses}–{s.ties}</td><td>{s.wins}–{s.losses}</td><td>{number(s.gameWinRate, "%")}</td><td>{number(s.averageInnings)}</td><td>{Math.abs(s.consistency.currentStreak)} {s.consistency.currentStreak > 0 ? "W" : "L"}</td><td>{s.longest}</td><td>{s.consistency.longestLossStreak}</td><td>{s.nineBallGames}</td><td>{s.nineBallGames ? s.nineBallEfficiency.differential : "—"}</td><td>{number(s.nineBallEfficiency.differentialPerRack)}</td></tr>;
        })}
      </tbody></table></div>
    </section>}
    {show("performance") && <IndividualMatchTrends matches={matches} player={statPlayer} opponent={filter} selfName={selfName} />}
  </>;
}

export function GameBallIcon({ gameType }: {gameType: string}) {
  if (!["eight_ball", "nine_ball"].includes(gameType)) return null;
  const nine = gameType === "nine_ball";
  return <svg className="apa-history-ball" viewBox="0 0 40 40" role="img" aria-label={nine ? "9-ball" : "8-ball"}>
    <circle cx="20" cy="20" r="18" fill={nine ? "#fffdf3" : "#171a20"} stroke="#8996a8" />
    {nine && <path d="M3.88 12 A18 18 0 0 0 3.88 28 H36.12 A18 18 0 0 0 36.12 12 Z" fill="#e8b91d" />}
    <ellipse cx="13" cy="8" rx="5" ry="2" fill="#fff" opacity=".28" />
    <circle cx="20" cy="20" r="9" fill="#fff" />
    <text x="20" y="20" dy=".35em" textAnchor="middle" fontSize="13" fontWeight="700" fill="#151515">{nine ? "9" : "8"}</text>
  </svg>;
}

export default function PracticeScreen({ section = "all", resumeMatchId = null, initialFilters = {}, onViewHistory = null, onOpenMatch = null, onCloseMatch = null }: ScreenProps) {
  const inRouter = useInRouterContext();
  const [categoryParam, setCategory] = useUrlSelection("category", "overview");
  const category = choice(categoryParam, ["overview", "performance", "eight", "nine", "opponents", "records", "activity", "timing"] as const, "overview");
  const [matches, setMatches] = useState<SavedPracticeMatch[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useUrlSelection("opponent", "", initialFilters.opponent || "");
  const [classificationFilter, setClassificationFilter] = useUrlSelection("classification", "", initialFilters.classification || "");
  const [formatFilter, setFormatFilter] = useUrlSelection("format", "", initialFilters.format || "");
  const [discipline, setDiscipline] = useUrlSelection("game", "", initialFilters.game || "");
  const [statPlayer, setStatPlayer] = useUrlSelection("player", section === "history" ? "" : SELF, initialFilters.player || (section === "history" ? "" : SELF));
  const [selfName, setSelfName] = useState(SELF);
  const [nameSetting, setNameSetting] = useState(SELF);
  const [from, setFrom] = useUrlSelection("from", "", initialFilters.from || "");
  const [to, setTo] = useUrlSelection("to", "", initialFilters.to || "");
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  const resumePending = useRef(resumeMatchId);

  useEffect(() => {
    const abort = new AbortController();
    request<PracticeListResponse>(api, "GET", undefined, abort.signal).then(result => {
      setMatches(result.matches);
      if (resumePending.current !== null && !onOpenMatch) {
        const match = result.matches.find(item => String(item.id) === resumePending.current && (section === "history" || !item.finished));
        if (match) setSelected(match.id);
        else setError(section === "history" ? "This match is no longer available." : "This unfinished match is no longer available.");
        resumePending.current = null;
      }
      setSelfName(result.practice_display_name || SELF);
      setNameSetting(result.practice_display_name || SELF);
    }).catch(err => { if (!abort.signal.aborted) setError(errorMessage(err)); });
    return () => abort.abort();
  }, [reload]);

  useEffect(() => {
    if (!onOpenMatch || matches === null) return;
    if (resumeMatchId === null) {
      setSelected(null);
      return;
    }
    const match = matches.find(item => String(item.id) === resumeMatchId);
    setSelected(match?.id ?? null);
    if (!match) setError("This match is no longer available.");
  }, [resumeMatchId, matches, onOpenMatch]);

  async function save(path: string, method: "POST" | "PATCH", data: PracticeMetadata | PracticeUpdate) {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true); setError("");
    try {
      const result = await request<PracticeSaveResponse>(path, method, data);
      setMatches(prev => {
        const others = (prev || []).filter(item => item.id !== (result.match?.id ?? result.id));
        return (result.match ? [...others, result.match] : others).sort((a, b) => b.played_on.localeCompare(a.played_on) || b.id - a.id);
      });
      setSelected(result.match?.id ?? null);
      if (result.match && String(result.match.id) !== resumeMatchId) onOpenMatch?.(result.match.id);
      else if (!result.match) onCloseMatch?.();
      return true;
    } catch (err) { setError(errorMessage(err)); return false; }
    finally { pending.current = false; setBusy(false); }
  }
  const active = matches?.find(match => match.id === selected);
  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true; setBusy(true); setError("");
    try {
      const result = await request<PracticePreferenceResponse>("/api/practice-preference", "PATCH", { practice_display_name: nameSetting });
      setSelfName(result.practice_display_name);
      setNameSetting(result.practice_display_name);
    } catch (err) { setError(errorMessage(err)); }
    finally { pending.current = false; setBusy(false); }
  }
  function closeMatchSetup() {
    setStartingMatch(false);
    setNameSetting(selfName);
    setError("");
  }
  function openSavedMatch(id: number) {
    closeMatchSetup();
    setSelected(id);
    onOpenMatch?.(id);
  }
  const names = [...new Map([SELF, ...(matches || []).flatMap(participants)].map(name => [opponentKey(name), name])).values()].sort((a, b) => displayName(a, selfName).localeCompare(displayName(b, selfName)));
  const effectiveDiscipline = section === "analytics" && category === "eight" ? "eight_ball" : section === "analytics" && category === "nine" ? "nine_ball" : discipline;
  const scoped = (matches || []).filter(match => (!formatFilter || raceFormat(match) === formatFilter) && (!classificationFilter || (match.classification || "practice") === classificationFilter) && (!effectiveDiscipline || match.game_type === effectiveDiscipline)  );
  const dated = scoped.filter(match => (!from || match.played_on >= from) && (!to || match.played_on <= to));
  const filtered = dated.filter(match => !filter || (!statPlayer && participants(match).some(name => opponentKey(name) === opponentKey(filter))) || match.games.some(game => {
    const rival = gameOpponent(match, game, statPlayer);
    return rival && opponentKey(rival) === opponentKey(filter);
  }) || (participants(match).some(name => opponentKey(name) === opponentKey(filter)) &&
    [match.player_name, match.opponent_name].some(name => opponentKey(name) === opponentKey(statPlayer)) &&
    [match.player_name, match.opponent_name].some(name => opponentKey(name) === opponentKey(filter))));
  return <>
    <h1>{{ all: "Practice Tracker", play: "Play", history: "History", analytics: "Analytics", settings: "Settings" }[section]}</h1>
    <p className="apa-muted">Your 8-ball and 9-ball practice, separate from league results.</p>
    {error && <div role="alert" className="apa-card apa-error">{error}<div className="apa-roster-actions"><button className="apa-secondary" disabled={busy} onClick={() => { setError(""); setReload(n => n + 1); }}>Reload saved data</button></div></div>}
    {matches == null ? (!error && <p>Loading practice matches…</p>) : active ? <MatchDetail key={active.id} match={active} names={names} selfName={selfName} busy={busy} mutate={(match, ...args) => save(api + "/" + match.id, "PATCH", practiceUpdate(match.revision, ...args))} onBack={() => { setSelected(null); setError(""); onCloseMatch?.(); }} /> : <>
      {section === "settings" && <section className="apa-card"><h2>Player preferences</h2><form className="apa-roster-form apa-practice-form" onSubmit={saveName}><label>My default player name<input maxLength={80} required value={nameSetting} onChange={e => setNameSetting(e.target.value)} /></label><button className="apa-secondary" disabled={busy || !nameSetting.trim() || nameSetting.trim() === selfName}>Save default name</button></form></section>}
      {(section === "all" || section === "play") && <>
      {(section === "play" || startingMatch) ? <section className="apa-card apa-new-practice-match"><h2>New practice match</h2>
        <form className="apa-roster-form apa-practice-form" onSubmit={saveName}>
          <label>My default player name<input maxLength={80} required value={nameSetting} onChange={e => setNameSetting(e.target.value)} /></label>
          <button className="apa-secondary" disabled={busy || !nameSetting.trim() || nameSetting.trim() === selfName}>Save default name</button>
        </form>
        <MatchForm key={selfName} names={names} selfName={selfName} busy={busy} onCancel={section === "play" ? undefined : closeMatchSetup} onSave={async data => { if (await save(api, "POST", data)) closeMatchSetup(); }} />
      </section> : <div className="apa-roster-actions"><button type="button" disabled={busy} onClick={() => setStartingMatch(true)}>Start match</button></div>}
      {matches.some(match => !match.finished) && <section className="apa-card"><h2>Resume match</h2>
        {matches.filter(match => !match.finished).map(match => <div className="apa-practice-history" key={match.id}><span>{matchTitle(match, selfName)} · {(match.mixed_players || participants(match).length > 2) ? match.games.length + " games" : resultScore(match)}<small>{match.played_on} · {raceLabel(match)}</small></span><button disabled={busy} onClick={() => openSavedMatch(match.id)}>Resume</button></div>)}
      </section>}
      </>}
      {section !== "play" && section !== "settings" && <>
      {section === "analytics" && <nav className="apa-nav" aria-label="Analytics categories">{([["overview","Overview"],["performance","Performance"],["eight","8-ball"],["nine","9-ball"],["opponents","Opponents"],["records","Records"],["activity","Activity"],["timing","Turn Timing"]] as const).map(([key,label]) => <button key={key} type="button" className="apa-secondary" aria-pressed={category === key} onClick={() => setCategory(key)}>{label}</button>)}</nav>}
      <section className="apa-card apa-roster-form apa-practice-filters">
        <h2>Filter history and statistics</h2>
        <label>Classification<select value={classificationFilter} onChange={e => setClassificationFilter(e.target.value)}><option value="">All matches</option><option value="practice">Practice</option><option value="competitive">Competitive</option></select></label>
        <label>Race format<select value={formatFilter} onChange={e => setFormatFilter(e.target.value)}><option value="">All formats</option><option value="open">Open-ended</option><option value="even">Even race</option><option value="handicap">Handicapped race</option></select></label>
        <label>Game<select value={effectiveDiscipline} disabled={section === "analytics" && ["eight","nine"].includes(category)} onChange={e => setDiscipline(e.target.value)}><option value="">Both games</option><option value="eight_ball">8-ball</option><option value="nine_ball">9-ball</option></select></label>
        <label>{section === "history" ? "Player" : "Statistics for"}<select value={statPlayer} onChange={e => { setStatPlayer(e.target.value, {opponent: ""}); if (!inRouter) setFilter(""); }}>{section === "history" && <option value="">All players</option>}{names.map(name => <option key={name} value={name}>{displayName(name, selfName)}</option>)}</select></label>
        <label>Against<select value={filter} onChange={e => setFilter(e.target.value)}><option value="">All opponents</option>{names.filter(name => opponentKey(name) !== opponentKey(statPlayer)).map(name => <option key={name} value={name}>{displayName(name, selfName)}</option>)}</select></label>
        <div className="apa-history-fields"><label>From<input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} /></label><label>Through<input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></label></div>
        <button className="apa-secondary" onClick={() => { setStatPlayer(section === "history" ? "" : SELF, {opponent: "", from: "", to: "", game: "", classification: "", format: ""}); if (!inRouter) { setFilter(""); setFrom(""); setTo(""); setDiscipline(""); setClassificationFilter(""); setFormatFilter(""); } }}>Clear filters</button>
      </section>
      {section !== "history" && <>
      {(section !== "analytics" || category === "activity") && <ActivityCalendar matches={dated} statPlayer={statPlayer} filter={filter} from={from} to={to} onSelect={(start, end) => { setFrom(start, {to: end}); if (!inRouter) setTo(end); }} />}
      {section === "analytics" && category === "activity" && onViewHistory && <div className="apa-roster-actions"><button className="apa-secondary" onClick={() => onViewHistory({ from, to, game: effectiveDiscipline, player: statPlayer, opponent: filter, classification: classificationFilter, format: formatFilter })}>View matching history</button></div>}
      {section === "analytics" && category === "overview" && <PeriodComparison matches={scoped} player={statPlayer} opponent={filter} from={from} to={to} />}
      {section === "analytics" && category === "timing" && <TurnTiming matches={dated} player={statPlayer} opponent={filter} />}
      {(section !== "analytics" || (category !== "activity" && category !== "timing")) && <Stats matches={dated} statPlayer={statPlayer} filter={filter} selfName={selfName} onOpenMatch={openSavedMatch} busy={busy} category={section === "analytics" ? category : "all"} />}
      </>}
      {section !== "analytics" && <section className="apa-card"><h2>Match history</h2>
        {!(section === "history" && statPlayer ? filtered.filter(match => historyMatchesPlayer(match, statPlayer)) : filtered).length && <p className="apa-muted">No matching practice records yet.</p>}
        {(section === "history" && statPlayer ? filtered.filter(match => historyMatchesPlayer(match, statPlayer)) : filtered).map(match => <div className="apa-practice-history" key={match.id}><span className="apa-history-match-label"><GameBallIcon gameType={match.game_type} /><span>{matchTitle(match, selfName)} · {(match.mixed_players || participants(match).length > 2) ? match.games.length + " games" : resultScore(match)}<small>{match.played_on} · {raceLabel(match)} · {titleFor(match, selfName)}</small></span></span><button className="apa-secondary" disabled={busy} onClick={() => openSavedMatch(match.id)}>View</button></div>)}
      </section>}
      </>}
    </>}
    <p className="apa-muted" role="status">{busy ? "Saving…" : ""}</p>
  </>;
}
