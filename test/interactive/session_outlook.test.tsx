import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import SessionOutlookScreen from "../../app/javascript/apa/SessionOutlookScreen";

const players = Array.from({ length: 5 }, (_, i) => ({ name: "Own " + i, external_id: String(i + 1), skill_level: 3 }));
const opponents = players.map((p, i) => ({ ...p, name: "Rival " + i, external_id: String(i + 21) }));
const home = { external_id: "12", name: "Own" };
const away = { external_id: "13", name: "Rival" };
const matches = [
  { external_id: "1", week: 1, home, away, scored: true, scores: { home: 9, away: 5 } },
  { external_id: "2", week: 2, home: away, away: home, status: "COMPLETED", scores: { home: 8, away: 0 } },
  { external_id: "3", week: 3, home, away, starts_at: "2099-01-01" },
  { external_id: "4", week: 4, home },
  { external_id: "5", week: 5, home, away, scored: true },
];
const team = {
  ...home,
  players,
  in_latest_sync: true,
  schedule: { matches },
  opponent_rosters: { "13": { players: opponents } },
};
function show(payload: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => payload })),
  );
  render(
    <MemoryRouter>
      <SessionOutlookScreen />
    </MemoryRouter>,
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
test("shows actual points and excludes unavailable weeks", async () => {
  show({ teams: [team] });
  expect(await screen.findByText("9 – 5")).toBeTruthy();
  expect(await screen.findByText("0 – 8")).toBeTruthy();
  expect(await screen.findByText("Actual score incomplete")).toBeTruthy();
  expect(screen.getAllByText("Projection unavailable")).toHaveLength(2);
  expect(screen.getByText("Covered points only")).toBeTruthy();
  expect(screen.getByText("Projected session record").closest("section")?.querySelector("strong")).toHaveTextContent(
    "1 – 1 – 0",
  );
  expect(screen.getByText(/2 \/ 5 matches covered/)).toBeTruthy();
  expect(screen.getByText("Projected finish").closest("section")).toHaveTextContent("forecast unavailable");
  const chart = screen.getByRole("img", { name: /cumulative covered points/i });
  expect(chart.querySelectorAll(".apa-outlook-actual-line")).toHaveLength(2);
  expect(chart.querySelectorAll(".apa-outlook-projected-line")).toHaveLength(0);
  const summary = screen.getByText("9 – 5").closest("summary")!;
  fireEvent.click(summary);
  expect(summary.parentElement?.querySelector("a")?.getAttribute("href")).toBe("/matches/12/1");
});
test("shows empty schedule and no teams", async () => {
  show({ teams: [{ ...team, schedule: null }] });
  expect(await screen.findByText("No synchronized schedule available.")).toBeTruthy();
  cleanup();
  show({ teams: [] });
  expect(await screen.findByText("No synchronized team available.")).toBeTruthy();
});
test("shows snapshot request failure", async () => {
  show({ error: "Snapshot failed" }, false);
  expect(await screen.findByRole("alert")).toHaveTextContent("Snapshot failed");
});
test("projects future match using historical evidence", async () => {
  const scores = players.map((p, i) => ({
    external_id: String(i + 100),
    match_external_id: "99",
    match_position: i + 1,
    player_external_id: p.external_id,
    opponent_external_id: opponents[i].external_id,
    starts_at: "2025-01-01",
    skill_level: 3,
    opponent_skill_level: 3,
    points: 3,
    opponent_points: 0,
    won: true,
  }));
  show({
    teams: [{ ...team, schedule: { matches: [matches[2]] } }],
    history_evidence: { "99": { status: "complete", scores } },
  });
  const summary = (await screen.findByText(/Most likely score.*% exact/)).closest("summary")!;
  const metric = screen.getByText("Projected session points").closest("section")!;
  expect(metric.querySelector("strong")?.textContent).toMatch(/^\d+$/);
  const record = screen.getByText("Projected session record").closest("section")!;
  const modes = record.querySelector("strong")!.textContent!.split(" / ");
  for (const mode of modes) {
    expect(mode).toMatch(/^\d+ – \d+ – \d+$/);
    expect(
      mode
        .split(" – ")
        .map(Number)
        .reduce((a, b) => a + b, 0),
    ).toBe(1);
  }
  expect(record).toHaveTextContent("W – L – T");
  expect(
    screen.getByRole("img", { name: /cumulative covered points/i }).querySelector(".apa-outlook-projected-line"),
  ).toBeTruthy();
  expect(
    screen.getByRole("img", { name: /cumulative covered points/i }).querySelector(".apa-outlook-band"),
  ).toBeTruthy();
  expect(within(summary).getByText("15")).toBeTruthy();
  const details = summary.parentElement as HTMLDetailsElement;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  expect(await screen.findByText("Pairing scenario")).toBeTruthy();
  expect(screen.getByLabelText("Pairing scenario")).toHaveValue("recommended");
  expect(screen.getByText("All-pairings risk (same lineup)")).toBeVisible();
  expect(screen.getByText("Meets 23-rule (total SL: 15)")).toBeTruthy();
  expect(screen.getByText("Most likely team score (recommended)")).toBeTruthy();
  expect(screen.getByText("Recommended lineup vs. Rival")).toBeTruthy();
});

test("does not connect the chart across a missing week and preserves zero actual scores", async () => {
  const schedule = [matches[0], { ...matches[3], week: 2 }, { ...matches[1], week: 3 }];
  show({ teams: [{ ...team, schedule: { matches: schedule } }] });
  expect(await screen.findByText("0 – 8")).toBeTruthy();
  const chart = screen.getByRole("img", { name: /cumulative covered points/i });
  expect(chart.querySelectorAll(".apa-outlook-actual-line")).toHaveLength(1);
  expect(chart.querySelectorAll("circle")).toHaveLength(2);
  expect(screen.getByText(/2 \/ 3 matches covered/)).toBeTruthy();
});

test("shows only synchronized standings and never invents session odds", async () => {
  show({
    teams: [{ ...team, schedule: { matches: [matches[0]] } }],
    division_evidence: {
      "12": {
        membership_complete: true,
        expected_team_count: 2,
        teams: [
          { ...home, schedule_imported: true },
          { ...away, schedule_imported: true },
        ],
        matches: [matches[0]],
      },
    },
  });
  expect(await screen.findByText("#1 (9 pts)")).toBeTruthy();
  expect(screen.getByText("Projected finish").closest("section")).toHaveTextContent("—");
  expect(screen.getByText("Session win probability").nextElementSibling).toHaveTextContent("Unavailable");
  expect(screen.getByText("Central 80% range (covered)").nextElementSibling).toHaveTextContent("—");
});

test("weekly projections respond to differing opponent histories at identical skill levels", async () => {
  const strong = { external_id: "14", name: "Strong rival" };
  const strongPlayers = opponents.map((p, i) => ({ ...p, external_id: String(i + 41) }));
  const scores = [opponents, strongPlayers].flatMap((roster, index) =>
    roster.flatMap((p, i) =>
      Array.from({ length: 4 }, (_, j) => ({
        external_id: `score-${index}-${i}-${j}`,
        match_external_id: `match-${index}-${i}-${j}`,
        match_position: 1,
        player_external_id: p.external_id,
        starts_at: "2025-12-01",
        skill_level: 3,
        opponent_skill_level: 3,
        points: index ? 3 : 0,
        opponent_points: index ? 0 : 3,
        won: Boolean(index),
      })),
    ),
  );
  show({
    teams: [
      {
        ...team,
        schedule: { matches: [matches[2], { ...matches[2], external_id: "6", week: 4, away: strong }] },
        opponent_rosters: { "13": { players: opponents }, "14": { players: strongPlayers } },
      },
    ],
    history_evidence: { "99": { status: "complete", scores } },
  });
  await screen.findByLabelText("Allow provisional and less-supported lineups");
  fireEvent.click(screen.getByLabelText("Allow provisional and less-supported lineups"));
  const weakSummary = (await screen.findByText("Rival", { selector: "summary strong" })).closest("summary")!;
  const strongSummary = screen.getByText("Strong rival", { selector: "summary strong" }).closest("summary")!;
  const probability = (summary: HTMLElement) =>
    Number(summary.querySelector(".apa-outlook-probability")!.textContent!.match(/([0-9.]+)%/)?.[1]);
  expect(probability(weakSummary)).toBeGreaterThan(probability(strongSummary));
  for (const summary of [weakSummary, strongSummary]) {
    expect(summary.querySelector(".apa-outlook-score")).toHaveTextContent(/^\d+ – \d+( \/ \d+ – \d+)*$/);
  }
  expect(within(weakSummary).getByText(/Most likely score.*% exact/)).toBeVisible();
  expect(within(strongSummary).getByText(/Own 0\/5 · Opponent 5\/5/)).toBeVisible();
});

test("weekly score, seasonal points and recommended matchup cards share the optimized pairing", async () => {
  // Each focal player has strong head-to-head results against one distinct opponent.
  const own = players.map((p) => ({ ...p, alias_external_id: "a" + p.external_id }));
  const rival = opponents.map((p) => ({ ...p, alias_external_id: "a" + p.external_id }));
  const scores = own.flatMap((p, i) =>
    Array.from({ length: 12 }, (_, j) => ({
      external_id: `score-${i}-${j}`,
      match_external_id: `match-${i}-${j}`,
      match_position: 1,
      player_external_id: p.external_id,
      alias_external_id: p.alias_external_id,
      opponent_external_id: rival[i].external_id,
      opponent_alias_external_id: rival[i].alias_external_id,
      starts_at: "2026-11-01",
      skill_level: 3,
      opponent_skill_level: 3,
      points: 3,
      opponent_points: 0,
      won: true,
    })),
  );
  show({
    teams: [
      { ...team, players: own, opponent_rosters: { "13": { players: rival } }, schedule: { matches: [matches[2]] } },
    ],
    history_evidence: { "99": { status: "complete", scores } },
  });
  const text = await screen.findByText(/Most likely score.*% exact/);
  const summary = text.closest("summary")!;
  const score = summary.querySelector(".apa-outlook-score")!.textContent!;
  expect(score).toMatch(/^\d+ – \d+( \/ \d+ – \d+)*$/);
  expect(summary).not.toHaveTextContent(/\d+\.\d+ – \d+\.\d+/);
  expect(screen.getByText("Projected session points")).toBeVisible();
  const details = summary.parentElement as HTMLDetailsElement;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  expect(await screen.findByLabelText("Pairing scenario")).toHaveValue("recommended");
  const risk = screen.getByText("All-pairings risk (same lineup)").nextElementSibling!;
  expect(risk).toHaveTextContent(/^\d+ – \d+( \/ \d+ – \d+)*$/);
  const scenario = screen.getByText(/Scenario score:/);
  expect(scenario).toHaveTextContent(score);
  expect(scenario).not.toHaveTextContent(/\d+\.\d+ – \d+\.\d+/);
  const individual = Array.from(details.querySelectorAll(".apa-individual-score strong"));
  expect(individual).toHaveLength(5);
  const sums = individual.reduce<[number, number]>(
    (sum, element) => {
      expect(element).toHaveTextContent(/^(3 – 0|2 – 0|2 – 1|1 – 2|0 – 2|0 – 3)$/);
      const [own, away] = element.textContent!.split(" – ").map(Number);
      return [sum[0] + own, sum[1] + away];
    },
    [0, 0],
  );
  expect(sums.join(" – ")).toBe(score.split(" / ")[0]);
  expect(details).not.toHaveTextContent(/\d+\.\d+ – \d+\.\d+/);
  fireEvent.change(screen.getByLabelText("Projection strategy"), { target: { value: "win" } });
  expect(await screen.findByText(/Most likely score.*% exact/)).toBeVisible();
  expect(screen.getByLabelText("Projection strategy")).toHaveValue("win");
});
