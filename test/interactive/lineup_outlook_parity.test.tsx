import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import { evidenceSensitivity, pairingSensitivity } from "../../app/javascript/apa/pairingSensitivity";
import { neutral } from "../../app/javascript/apa/lineupProjection";
import SessionOutlookScreen from "../../app/javascript/apa/SessionOutlookScreen";
import LineupsScreen from "../../app/javascript/apa/LineupsScreen";

const own = Array.from({ length: 5 }, (_, i) => ({
  external_id: String(i + 1),
  alias_external_id: "a" + i,
  name: "Own " + i,
  skill_level: 3,
}));
const rival = Array.from({ length: 5 }, (_, i) => ({
  external_id: String(i + 21),
  alias_external_id: "b" + i,
  name: "Rival " + i,
  skill_level: 3,
}));
const home = { external_id: "12", name: "Own" };
const away = { external_id: "13", name: "Rival" };
const match = { external_id: "99", week: 2, starts_at: "2099-01-01", home, away };
const team = {
  ...home,
  players: own,
  in_latest_sync: true,
  schedule: { matches: [match] },
  opponent_rosters: { "13": { players: rival } },
};

// Equal skill levels, but known matchup advantages. The optimized mode is 8–6
// while the equal-weight aggregate is 7–7 (as in the reported discrepancy).
const scores = own.flatMap((player, i) =>
  rival.flatMap((opponent, j) =>
    Array.from({ length: i === j ? 8 : 1 }, (_, k) => ({
      external_id: `s-${i}-${j}-${k}`,
      match_external_id: `m-${i}-${j}-${k}`,
      match_position: 1,
      player_external_id: player.external_id,
      alias_external_id: player.alias_external_id,
      opponent_external_id: opponent.external_id,
      opponent_alias_external_id: opponent.alias_external_id,
      skill_level: 3,
      opponent_skill_level: 3,
      points: i === j ? 2 : 0,
      opponent_points: i === j ? 1 : 2,
      won: i === j,
      starts_at: "2026-11-01",
    })),
  ),
);
const snapshot = { teams: [team], history_evidence: { history: { scores } } };
const plan = { availability: {}, required_player_ids: [], lineup_player_ids: [] };

afterEach(() => vi.useRealTimers());

function setup(path = "/session-outlook") {
  vi.setSystemTime(new Date("2026-12-31T00:00:00Z"));
  sessionStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url === "/api/league-snapshot" ? snapshot : plan),
    })),
  );
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/session-outlook" element={<SessionOutlookScreen />} />
        <Route path="/lineups" element={<LineupsScreen />} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

function matchupCards(root: Element) {
  return Array.from(root.querySelectorAll(".apa-match-card-list .apa-individual-match-grid")).map((card) => ({
    players: Array.from(card.querySelectorAll(".apa-individual-player span")).map((player) => player.textContent),
    score: card.querySelector(".apa-individual-score strong")?.textContent,
  }));
}

async function assertPlanner(score: string, win: string, strategy: string, cards: ReturnType<typeof matchupCards>) {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Continue to matchup strategy" }, { timeout: 10000 }));
  expect(screen.getByLabelText("Ranking strategy")).toHaveValue(strategy);
  const recommendation = screen.getByRole("heading", { name: "Recommended lineup" }).closest("section")!;
  expect(within(recommendation).getByText(/Most likely final score/).previousElementSibling).toHaveTextContent(score);
  expect(within(recommendation).getByText("Win probability").previousElementSibling).toHaveTextContent(win);
  const alternatives = screen.getByRole("heading", { name: /Compare alternative lineups/ }).closest("section")!;
  const row = within(alternatives).getByRole("table").querySelector("tbody tr")!;
  expect(row.children[4]).toHaveTextContent(score);
  expect(row.children[4]).toHaveTextContent(win);
  expect(row.children[5]).toHaveTextContent("7 – 7");
  const detail = screen.getByText("Lineup #1 · View full matchups").closest("details")!;
  detail.open = true;
  const scenario = within(detail);
  expect(scenario.getByLabelText("Pairing scenario")).toHaveValue("recommended");
  expect(scenario.getByText(/Scenario score:/)).toHaveTextContent(score);
  expect(scenario.getByText(/Scenario score:/)).toHaveTextContent(win);
  expect(
    scenario.getAllByText(/Prior estimate|Own history|Own \+ opponent history|Opponent-only history/),
  ).toHaveLength(5);
  expect(matchupCards(detail)).toEqual(cards);
  const sensitivity = scenario.getByText("Prediction sensitivity analysis").closest("details")!;
  expect(within(sensitivity).queryByRole("progressbar")).not.toBeInTheDocument();
  sensitivity.open = true;
  fireEvent(sensitivity, new Event("toggle"));
  expect(await within(sensitivity).findByText("Current prior")).toBeVisible();
  expect(within(sensitivity).getByText("Half prior weight")).toBeVisible();
  expect(within(sensitivity).getByText("Double prior weight")).toBeVisible();
  expect(within(sensitivity).getAllByRole("progressbar")).toHaveLength(9);
  for (const label of ["Prior strength", "Historical half-life", "Opponent evidence weight", "Reading the results"]) {
    expect(within(sensitivity).getByLabelText(`Explain ${label}`)).toBeVisible();
  }
  for (const label of ["Current prior", "365 days", "1× current"]) {
    const row = within(sensitivity).getByText(label).closest(".apa-sensitivity-row")!;
    expect(row).toHaveAttribute("data-current", "true");
    expect(row).toHaveTextContent(win);
    expect(row).toHaveTextContent("0.0 pp");
  }
}

test.each(["points", "win"])(
  "outlook and planner show the same conditional score, probability and %s strategy",
  async (strategy) => {
    const user = setup();
    expect(await screen.findByLabelText("Projection strategy")).toHaveValue("points");
    if (strategy !== "points") await user.selectOptions(screen.getByLabelText("Projection strategy"), strategy);
    const summary = (await screen.findByText(/Most likely score.*% exact/)).closest("summary")!;
    const score = summary.querySelector(".apa-outlook-score")!.textContent!;
    const probability = summary.querySelector(".apa-outlook-probability")!.textContent!.match(/\d+\.\d+%/)![0];
    if (strategy === "points") expect(score).toBe("8 – 6");
    const detail = summary.closest("details")!;
    detail.open = true;
    fireEvent(detail, new Event("toggle"));
    expect(await screen.findByText("All-pairings risk (same lineup)")).toBeVisible();
    expect(screen.getByText("All-pairings risk (same lineup)").nextElementSibling).toHaveTextContent("7 – 7");
    const link = within(detail).getByRole("link", { name: "View match plan" });
    expect(link).toHaveAttribute("href", `/lineups?team=12&match=99&strategy=${strategy}`);
    const cards = matchupCards(detail);
    expect(cards).toHaveLength(5);
    await user.click(link);
    await assertPlanner(score, probability, strategy, cards);
  },
  15000,
);

test.each(["", "&strategy=invalid"])(
  "direct planner links default to the same highest-points strategy (%s)",
  async (query) => {
    setup("/lineups?team=12&match=99" + query);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Continue to matchup strategy" }, { timeout: 10000 }));
    expect(screen.getByLabelText("Ranking strategy")).toHaveValue("points");
    const card = screen.getByRole("heading", { name: "Recommended lineup" }).closest("section")!;
    expect(within(card).getByText(/Most likely final score/).previousElementSibling).toHaveTextContent("8 – 6");
  },
  15000,
);

test("prior sensitivity preserves neutral estimates and rejects missing weights", () => {
  expect(pairingSensitivity([null], 2)?.winProbability).toBeCloseTo(0.5);
  expect(pairingSensitivity([{ scoreDistribution: { outcomes: neutral } }], 2)).toBeNull();
  const prediction = {
    scoreDistribution: {
      outcomes: neutral.map((o, i) => ({ ...o, probability: i === 0 ? 0.5 : 0.1 })),
      priorWeight: 6,
      evidenceWeight: 6,
    },
  };
  expect(pairingSensitivity([prediction], 1)?.winProbability).toBeCloseTo(0.7);
  expect(pairingSensitivity([prediction], 0.5)?.winProbability).toBeCloseTo(0.7666667);
  expect(pairingSensitivity([prediction], 2)?.winProbability).toBeCloseTo(0.6333333);
});

test("historical sensitivity reweights only the selected evidence assumption", () => {
  const prediction = {
    scoreDistribution: { outcomes: neutral, priorWeight: 6 },
    contributingMatches: [
      { points: 3, opponent_points: 0, won: true, weight: 1, recency: 0.5, evidencePerspective: "own" as const },
      { points: 0, opponent_points: 3, won: false, weight: 2, recency: 1, evidencePerspective: "opponent" as const },
    ],
  };
  expect(evidenceSensitivity([prediction], "recency", 1)?.winProbability).toBeCloseTo(4 / 9);
  expect(evidenceSensitivity([prediction], "recency", 0.5)?.winProbability).toBeCloseTo(3.5 / 8.5);
  expect(evidenceSensitivity([prediction], "opponent", 0.5)?.winProbability).toBeCloseTo(0.5);
  expect(evidenceSensitivity([prediction], "opponent", 2)?.winProbability).toBeCloseTo(4 / 11);
  expect(evidenceSensitivity([null], "recency", 2)?.winProbability).toBeCloseTo(0.5);
  expect(evidenceSensitivity([{ scoreDistribution: { outcomes: neutral } }], "opponent", 2)).toBeNull();
});
