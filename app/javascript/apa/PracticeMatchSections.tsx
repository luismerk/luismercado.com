import { api } from "./practiceApi";
import { MatchForm } from "./MatchForm";
import { matchTitle, raceLabel, resultScore, titleFor } from "./practicePresentation";
import { GameBallIcon } from "./GameBallIcon";
import type { FormEvent } from "react";
import type { PracticeMetadata, PracticeUpdate, SavedPracticeMatch } from "../types/practice.ts";
import { historyMatchesPlayer, participants } from "./practiceStatistics";

export function NewPracticeMatch({
  saveName,
  nameSetting,
  setNameSetting,
  busy,
  selfName,
  names,
  section,
  closeMatchSetup,
  save,
}: {
  saveName: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  nameSetting: string;
  setNameSetting: import("react").Dispatch<import("react").SetStateAction<string>>;
  busy: boolean;
  selfName: string;
  names: string[];
  section: "all" | "play";
  closeMatchSetup: () => void;
  save: (path: string, method: "POST" | "PATCH", data: PracticeMetadata | PracticeUpdate) => Promise<boolean>;
}) {
  return (
    <section className="apa-card apa-new-practice-match">
      <h2>New practice match</h2>
      <form className="apa-roster-form apa-practice-form" onSubmit={saveName}>
        <label>
          My default player name
          <input maxLength={80} required value={nameSetting} onChange={(e) => setNameSetting(e.target.value)} />
        </label>
        <button className="apa-secondary" disabled={busy || !nameSetting.trim() || nameSetting.trim() === selfName}>
          Save default name
        </button>
      </form>
      <MatchForm
        key={selfName}
        names={names}
        selfName={selfName}
        busy={busy}
        onCancel={section === "play" ? undefined : closeMatchSetup}
        onSave={async (data) => {
          if (await save(api, "POST", data)) {
            closeMatchSetup();
          }
        }}
      />
    </section>
  );
}

export function PracticeMatchHistory({
  section,
  statPlayer,
  filtered,
  selfName,
  busy,
  openSavedMatch,
}: {
  section: "all" | "history";
  statPlayer: string;
  filtered: SavedPracticeMatch[];
  selfName: string;
  busy: boolean;
  openSavedMatch: (id: number) => void;
}) {
  return (
    <section className="apa-card">
      <h2>Match history</h2>
      {!(
        section === "history" && statPlayer
          ? filtered.filter((match) => historyMatchesPlayer(match, statPlayer))
          : filtered
      ).length && <p className="apa-muted">No matching practice records yet.</p>}
      {(section === "history" && statPlayer
        ? filtered.filter((match) => historyMatchesPlayer(match, statPlayer))
        : filtered
      ).map((match) => (
        <div className="apa-practice-history" key={match.id}>
          <span className="apa-history-match-label">
            <GameBallIcon gameType={match.game_type} />
            <span>
              {matchTitle(match, selfName)} ·{" "}
              {match.mixed_players || participants(match).length > 2
                ? match.games.length + " games"
                : resultScore(match)}
              <small>
                {match.played_on} · {raceLabel(match)} · {titleFor(match, selfName)}
              </small>
            </span>
          </span>
          <button className="apa-secondary" disabled={busy} onClick={() => openSavedMatch(match.id)}>
            View
          </button>
        </div>
      ))}
    </section>
  );
}
