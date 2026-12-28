import { MatchDetail } from "./MatchDetail";
import { finishLabels } from "./practiceFormHelpers";
import { MatchForm } from "./MatchForm";
import { PeriodComparison } from "./PeriodComparison";
import { IndividualMatchTrends } from "./IndividualMatchTrends";
import { BreakDetails } from "./BreakDetails";
import { ConsistencyDetails } from "./ConsistencyDetails";
import { RollingTrends } from "./RollingTrends";
import { ActivityCalendar } from "./ActivityCalendar";
import { choice, number, displayName, matchTitle, raceLabel, resultScore, titleFor } from "./practicePresentation";
import { GameBallIcon } from "./GameBallIcon";
import type { FormEvent } from "react";
import "./practiceEndTurn.css";
import { useInRouterContext } from "react-router-dom";
import { useUrlSelection } from "../pool/useUrlSelection";
import { TurnTiming } from "./TurnTiming";
import type { PracticeFilters, PracticeListResponse, PracticeMatch, PracticeMetadata, PracticePreferenceResponse, PracticeSaveResponse, PracticeUpdate, SavedPracticeMatch } from "../types/practice.ts";
import { practiceUpdate } from "../types/practice.ts";
import { useEffect, useRef, useState } from "react";
import { historyMatchesPlayer, SELF, opponentKey, practiceStatistics, participants, gameOpponent } from "./practiceStatistics";

import { raceFormat } from "./practicePeriods";

type PracticeSection = "all" | "play" | "history" | "analytics" | "settings";
type StatsCategory = "all" | "overview" | "performance" | "eight" | "nine" | "opponents" | "records" | "activity" | "timing";

type StatsProps = {matches: PracticeMatch[]; statPlayer: string; filter: string; selfName: string; category?: StatsCategory; onOpenMatch: (id: number) => void; busy: boolean};

type ScreenProps = {section?: PracticeSection; resumeMatchId?: string | null; initialFilters?: PracticeFilters; onViewHistory?: ((filters: Record<string, string>) => void) | null; onOpenMatch?: ((id: number) => void) | null; onCloseMatch?: (() => void) | null};

// Select controls emit strings; only accept one of their rendered choices.

const errorMessage = (error: unknown): string => error instanceof Error ? error.message : String(error);

const api = "/api/practice-matches";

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

export { GameBallIcon } from "./GameBallIcon";

export { RollingTrends } from "./RollingTrends";

export { ConsistencyDetails } from "./ConsistencyDetails";

export { BreakDetails } from "./BreakDetails";

export { MatchForm } from "./MatchForm";

export { MatchDetail } from "./MatchDetail";
