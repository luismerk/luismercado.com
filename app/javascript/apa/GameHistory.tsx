import type { SavedPracticeMatch, GameEditPayload } from "../types/practice";
import { GameEdit } from "./GameEdit";
import { GameElapsedCell } from "./GameElapsedCell";
import { displayName, breakerLabel, winnerLabel } from "./practicePresentation";
import { finishLabels } from "./practiceFormHelpers";
import { pointCount, scratchHistoryVisibility } from "./practiceStatistics";

interface GameHistoryProps {
  match: SavedPracticeMatch;
  names: string[];
  selfName: string;
  busy: boolean;
  editing: number | "players" | "match" | null;
  onEdit: (id: number | null) => void;
  onSave: (data: GameEditPayload) => void;
}

export function GameHistory({ match, names, selfName, busy, editing, onEdit, onSave }: GameHistoryProps) {
  const nine = match.game_type === "nine_ball";
  const { showScratches, showMissingScratchLegend } = scratchHistoryVisibility(match);
  const columns = [
    "Game",
    "Players",
    "Breaker",
    "Winner",
    nine ? "Points P1–P2" : "Finish",
    "Innings",
    "Elapsed",
    "P1 def.",
    "P2 def.",
    ...(showScratches ? ["P1 scr.", "P2 scr."] : []),
    "Edit",
  ];
  return (
    <section className="apa-card">
      <h2>Game history</h2>
      {!match.games.length ? (
        <p className="apa-muted">No completed games.</p>
      ) : (
        <GameHistoryTable
          columns={columns}
          match={match}
          selfName={selfName}
          nine={nine}
          showScratches={showScratches}
          busy={busy}
          onEdit={onEdit}
        />
      )}
      {!nine && !!match.games.length && (
        <p className="apa-muted">* Opponent scratched on the 8-ball · ★ 8-ball on the break</p>
      )}
      {!!match.games.length && (
        <p className="apa-muted">
          Elapsed: recorded playing time when all turns are available; ≈ indicates an estimated interval from match
          creation or previous game completion, including downtime. — indicates unavailable timing.
        </p>
      )}
      {showMissingScratchLegend && (
        <p className="apa-muted">— indicates scratch totals were not recorded for that game.</p>
      )}
      {match.games
        .filter((game) => game.id === editing)
        .map((game) => (
          <GameEdit
            key={game.id}
            game={game}
            match={match}
            names={names}
            selfName={selfName}
            busy={busy}
            onSave={onSave}
            onCancel={() => onEdit(null)}
          />
        ))}
    </section>
  );
}

function GameHistoryTable({
  columns,
  match,
  selfName,
  nine,
  showScratches,
  busy,
  onEdit,
}: {
  columns: string[];
  match: SavedPracticeMatch;
  selfName: string;
  nine: boolean;
  showScratches: boolean;
  busy: boolean;
  onEdit: (id: number | null) => void;
}) {
  return (
    <div className="apa-stat-table-wrap" tabIndex={0} aria-label="Practice game history">
      <table className="apa-stat-table">
        <thead>
          <tr>
            {columns.map((label) => (
              <th scope="col" key={label}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {match.games.map((game) => (
            <tr key={game.id}>
              <th scope="row">{game.game_number}</th>
              <td>
                {displayName(game.player_name, selfName)} vs {displayName(game.opponent_name, selfName)}
              </td>
              <td>{breakerLabel(game, selfName)}</td>
              <td>
                {winnerLabel(game, match, selfName)}
                {game.finish_reason === "eight_scratch" && (
                  <span aria-label=" (opponent scratched on the 8)" title="Opponent scratched on the 8">
                    {" "}
                    *
                  </span>
                )}
                {game.finish_reason === "eight_on_break" && (
                  <span aria-label=" (8 on the break)" title="8 on the break">
                    {" "}
                    ★
                  </span>
                )}
              </td>
              {nine ? (
                <td>
                  {pointCount(game.point_order, "1")}–{pointCount(game.point_order, "2")}
                </td>
              ) : (
                <td>{game.finish_reason ? finishLabels[game.finish_reason] || "—" : "—"}</td>
              )}
              <td>{game.innings}</td>
              <GameElapsedCell game={game} match={match} />
              <td>{game.player_defensive_shots}</td>
              <td>{game.opponent_defensive_shots}</td>
              {showScratches && (
                <>
                  <td>{game.player_scratches ?? "—"}</td>
                  <td>{game.opponent_scratches ?? "—"}</td>
                </>
              )}
              <td>
                <button
                  className="apa-secondary"
                  aria-label={"Edit game " + game.game_number}
                  disabled={busy}
                  onClick={() => onEdit(game.id)}
                >
                  Edit
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
