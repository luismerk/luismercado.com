import type {
  CounterDelta,
  FinishReason,
  LiveCounter,
  PlayerSide,
  PracticeActionArgs,
  SavedPracticeMatch,
} from "../types/practice";
import { draftIsEmpty } from "./practiceFormHelpers";
import { NineBallCounters } from "./NineBallCounters";
import { ShootingControls } from "./ShootingControls";
import { RackCounters } from "./RackCounters";
import { GameHistory } from "./GameHistory";
import { ChangePlayers } from "./ChangePlayers";
import { MatchSettings } from "./MatchSettings";
import { displayName } from "./practicePresentation";
import { RackFinishDialog } from "./RackFinishDialog";
import { MobileScoring } from "./MobileScoring";
import { MatchScoreboard } from "./MatchScoreboard";
import { SessionScoreboard } from "./SessionScoreboard";
import { participants } from "./practiceStatistics";
import { matchTitle } from "./practicePresentation";
import { GameSetup } from "./GameSetup";
import { useState } from "react";
import { raceLabel, titleFor } from "./practicePresentation";

type MatchDetailProps = {
  match: SavedPracticeMatch;
  names: string[];
  selfName: string;
  busy: boolean;
  mutate: (match: SavedPracticeMatch, ...args: PracticeActionArgs) => Promise<boolean>;
  onBack: () => void;
};

export function MatchDetail({ match, names, selfName, busy, mutate, onBack }: MatchDetailProps) {
  const [editing, setEditing] = useState<number | "players" | "match" | null>(null);
  const [confirm, setConfirm] = useState<"" | "undo" | "finish" | "delete">("");
  const [finishWinner, setFinishWinner] = useState<PlayerSide | null>(null);
  const winnerName = finishWinner === "player" ? match.player_name : match.opponent_name;
  const loserName = finishWinner === "player" ? match.opponent_name : match.player_name;
  const finishGame = async (reason: FinishReason | null) => {
    if (finishWinner && (await action("win", { winner: finishWinner, finish_reason: reason }))) {
      setFinishWinner(null);
    }
  };
  const draftEmpty = draftIsEmpty(match);
  const scoringBusy = busy || !match.game_started;
  const nine = match.game_type === "nine_ball";
  const rotatingSession = match.finished && match.player_race_to == null && participants(match).length > 2;
  const action = async (...args: PracticeActionArgs) => {
    const type = args[0];
    const success = args.length === 1 ? await mutate(match, args[0], {}) : await mutate(match, ...args);
    if (success && !["count", "point"].includes(type)) {
      setFinishWinner(null);
    }
    return success;
  };
  const adjust = (counter: LiveCounter) => (delta: CounterDelta) => action("count", { counter, delta });
  const adjustPoint = (side: PlayerSide) => (delta: CounterDelta) => action("point", { side, delta });
  const save = async (...args: PracticeActionArgs) => {
    if (await action(...args)) {
      setEditing(null);
    }
  };
  const markWinner = (side: PlayerSide) => {
    if (nine) {
      void action("win", { winner: side });
    } else {
      setFinishWinner(side);
    }
  };
  return (
    <>
      <MobileScoring
        match={match}
        selfName={selfName}
        disabled={scoringBusy || !!finishWinner || !!editing || !!confirm}
        onWin={markWinner}
        onEndTurn={(side) => {
          void action("end_turn", { side });
        }}
      />
      <button className="apa-secondary" onClick={onBack} disabled={busy}>
        ← Practice overview
      </button>
      <MatchScoring
        rotatingSession={rotatingSession}
        match={match}
        selfName={selfName}
        scoringBusy={scoringBusy}
        markWinner={markWinner}
        nine={nine}
        finishWinner={finishWinner}
        winnerName={winnerName}
        loserName={loserName}
        busy={busy}
        finishGame={finishGame}
        setFinishWinner={setFinishWinner}
        action={action}
        adjustPoint={adjustPoint}
        adjust={adjust}
        editing={editing}
        names={names}
        draftEmpty={draftEmpty}
        save={save}
        setEditing={setEditing}
        setConfirm={setConfirm}
      />
      <GameHistory
        match={match}
        names={names}
        selfName={selfName}
        busy={busy}
        editing={editing}
        onEdit={setEditing}
        onSave={(data) => save("edit_game", data)}
      />
      <MatchSettings
        match={match}
        names={names}
        selfName={selfName}
        busy={busy}
        editing={editing === "match"}
        confirm={confirm}
        onSave={(data) => save("edit_match", data)}
        onEdit={(active) => setEditing(active ? "match" : null)}
        onConfirmChange={setConfirm}
        onConfirm={(value) => action(value)}
      />
    </>
  );
}

type MatchScoringProps = {
  rotatingSession: boolean;
  match: SavedPracticeMatch;
  selfName: string;
  scoringBusy: boolean;
  markWinner: (side: PlayerSide) => void;
  nine: boolean;
  finishWinner: PlayerSide | null;
  winnerName: string;
  loserName: string;
  busy: boolean;
  finishGame: (reason: FinishReason | null) => Promise<void>;
  setFinishWinner: import("react").Dispatch<import("react").SetStateAction<PlayerSide | null>>;
  action: (...args: PracticeActionArgs) => Promise<boolean>;
  adjustPoint: (side: PlayerSide) => (delta: CounterDelta) => Promise<boolean>;
  adjust: (counter: LiveCounter) => (delta: CounterDelta) => Promise<boolean>;
  editing: number | "match" | "players" | null;
  names: string[];
  draftEmpty: boolean;
  save: (...args: PracticeActionArgs) => Promise<void>;
  setEditing: import("react").Dispatch<import("react").SetStateAction<number | "match" | "players" | null>>;
  setConfirm: import("react").Dispatch<import("react").SetStateAction<"" | "finish" | "undo" | "delete">>;
};

function MatchScoring({
  rotatingSession,
  match,
  selfName,
  scoringBusy,
  markWinner,
  nine,
  finishWinner,
  winnerName,
  loserName,
  busy,
  finishGame,
  setFinishWinner,
  action,
  adjustPoint,
  adjust,
  editing,
  names,
  draftEmpty,
  save,
  setEditing,
  setConfirm,
}: MatchScoringProps) {
  return (
    <section className="apa-card">
      <h2>
        {rotatingSession
          ? matchTitle(match, selfName)
          : `${displayName(match.player_name, selfName)} vs ${displayName(match.opponent_name, selfName)}`}
      </h2>
      <p className="apa-muted">
        {match.played_on} · {raceLabel(match)} · {titleFor(match, selfName)}
      </p>
      {match.finished ? (
        <SessionScoreboard match={match} selfName={selfName} />
      ) : (
        <MatchScoreboard match={match} selfName={selfName} disabled={scoringBusy} onWin={markWinner} />
      )}
      {!match.finished && (
        <>
          {!nine && finishWinner && (
            <RackFinishDialog
              winnerName={displayName(winnerName, selfName)}
              loserName={displayName(loserName, selfName)}
              busy={busy}
              trackScratches={match.track_scratches}
              onFinish={finishGame}
              onCancel={() => setFinishWinner(null)}
            />
          )}
          <GameSetup match={match} selfName={selfName} busy={busy} action={action} />
          {nine && (
            <NineBallCounters match={match} selfName={selfName} scoringBusy={scoringBusy} adjustPoint={adjustPoint} />
          )}
          <ShootingControls match={match} selfName={selfName} scoringBusy={scoringBusy} action={action} />
          <RackCounters match={match} selfName={selfName} scoringBusy={scoringBusy} adjust={adjust} />
        </>
      )}
      <MatchActions
        match={match}
        editing={editing}
        names={names}
        selfName={selfName}
        busy={busy}
        draftEmpty={draftEmpty}
        save={save}
        setEditing={setEditing}
        setConfirm={setConfirm}
        action={action}
      />
      {!draftEmpty && <p className="apa-muted">Finish or cancel the current game before undoing or ending a match.</p>}
    </section>
  );
}

function MatchActions({
  match,
  editing,
  names,
  selfName,
  busy,
  draftEmpty,
  save,
  setEditing,
  setConfirm,
  action,
}: {
  match: SavedPracticeMatch;
  editing: number | "match" | "players" | null;
  names: string[];
  selfName: string;
  busy: boolean;
  draftEmpty: boolean;
  save: (...args: PracticeActionArgs) => Promise<void>;
  setEditing: import("react").Dispatch<import("react").SetStateAction<number | "match" | "players" | null>>;
  setConfirm: import("react").Dispatch<import("react").SetStateAction<"" | "finish" | "undo" | "delete">>;
  action: (...args: PracticeActionArgs) => Promise<boolean>;
}) {
  return (
    <>
      {!match.finished && match.player_race_to == null && (
        <>
          {editing === "players" ? (
            <ChangePlayers
              match={match}
              names={names}
              selfName={selfName}
              busy={busy || !draftEmpty}
              onSave={(data) => save("change_players", data)}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <button className="apa-secondary" disabled={busy || !draftEmpty} onClick={() => setEditing("players")}>
              Change players
            </button>
          )}
        </>
      )}
      <div className="apa-roster-actions">
        {!!match.games.length && (
          <button className="apa-secondary" disabled={busy || !draftEmpty} onClick={() => setConfirm("undo")}>
            Undo last game
          </button>
        )}
        {!match.finished && match.player_race_to == null && (
          <button disabled={busy || !draftEmpty || !match.games.length} onClick={() => setConfirm("finish")}>
            End match
          </button>
        )}
        {match.manually_finished && (
          <button disabled={busy} onClick={() => action("reopen")}>
            Reopen match
          </button>
        )}
      </div>
    </>
  );
}
