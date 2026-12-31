import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, test, vi } from "vitest";
import { TeamLineups } from "../../app/javascript/apa/LineupsScreen.tsx";

const players = Array.from({ length: 6 }, (_, i) => ({
  name: "Own " + (i + 1),
  external_id: String(i + 1),
  alias_external_id: String(101 + i),
  skill_level: 3,
}));
const opponents = Array.from({ length: 5 }, (_, i) => ({
  name: "Rival " + (i + 1),
  external_id: String(21 + i),
  alias_external_id: String(201 + i),
  skill_level: 3,
}));
const team = {
  external_id: "12",
  name: "Own",
  players,
  opponent_rosters: { "13": { name: "Rival", players: opponents } },
};
const match = {
  external_id: "99",
  starts_at: "2099-01-01",
  home: { external_id: "12", name: "Own" },
  away: { external_id: "13", name: "Rival" },
};
const empty = { availability: {}, required_player_ids: [], lineup_player_ids: [] };
const history = {
  a: {
    status: "complete",
    scores: [
      {
        external_id: "history:a",
        match_external_id: "a",
        match_position: 1,
        player_external_id: "1",
        alias_external_id: "101",
        skill_level: 3,
        opponent_skill_level: 3,
        won: true,
        points: 3,
        opponent_points: 0,
        starts_at: "2026-01-01",
      },
    ],
  },
};
const response = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
async function setup(evidence: React.ComponentProps<typeof TeamLineups>["normalizedHistory"] = history, roster = team) {
  const fetch = vi.fn<(url: string, opts: { method?: string; body: string }) => Promise<ReturnType<typeof response>>>(
    () => Promise.resolve(response(empty)),
  );
  vi.stubGlobal("fetch", fetch);
  render(
    <MemoryRouter>
      <TeamLineups team={roster} match={match} teams={[roster]} normalizedHistory={evidence} />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Continue to matchup strategy" }));
  return { user, fetch };
}
const section = (name: string | RegExp) => within(screen.getByRole("heading", { name }).closest("section")!);
const recommendation = () => section("Recommended lineup");
const ranking = () => screen.getByLabelText("Ranking strategy");
test.each([
  ["margin", "Highest projected margin"],
  ["upside", "Highest winning upside"],
  ["safe", "Best worst-case margin"],
  ["points", "Highest projected points"],
  ["win", "Highest win probability"],
  ["loss", "Lowest loss probability"],
])("ranking strategy %s updates recommendation label", async (value, label) => {
  const { user } = await setup();
  await user.selectOptions(ranking(), value);
  expect(ranking()).toHaveValue(value);
  expect(recommendation().getByText(label, { exact: true })).toBeVisible();
});
test("historical win creates favorable outlook", async () => {
  await setup();
  expect(section("Team outlook").getByText("Favorable lineups available")).toBeVisible();
});
test("recommended roster includes player with positive evidence", async () => {
  await setup();
  expect(recommendation().getByText("Own 1", { exact: true })).toBeVisible();
  expect(recommendation().getAllByRole("listitem")).toHaveLength(5);
});
test("recommendation displays win tie and loss probabilities", async () => {
  await setup();
  for (const label of ["Win probability", "Tie probability", "Loss probability"]) {
    expect(recommendation().getByText(label).parentElement!.querySelector("strong")!.textContent).toMatch(
      /^\d+(\.\d+)?%$/,
    );
  }
});
test("recommendation explicitly distinguishes coverage from confidence", async () => {
  await setup();
  expect(recommendation().getByText(/These are coverage rates, not confidence levels/)).toBeVisible();
});
test("recommended lineup can be selected and saved", async () => {
  const { user, fetch } = await setup();
  await user.click(recommendation().getByRole("button", { name: "Use recommended lineup" }));
  expect(recommendation().getByRole("button", { name: "Recommended lineup selected" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await user.click(recommendation().getByRole("button", { name: "Save current plan" }));
  expect(await recommendation().findByText("Match plan saved.")).toBeVisible();
  const body = JSON.parse(fetch.mock.calls.find(([, opts]) => opts.method === "PUT")![1].body);
  expect(body.lineup_player_ids).toHaveLength(5);
  expect(body.lineup_player_ids).toContain("1");
});
test("strategy pairing lists five distinct opponent targets", async () => {
  await setup();
  const outlook = section("Team outlook");
  const breakdown = outlook.getByText(/One most probable outcome path/).parentElement!;
  const rows = [...breakdown.querySelectorAll(".apa-match-card-list .apa-individual-match-grid")];
  expect(rows).toHaveLength(5);
  expect(new Set(rows.map((row) => row.querySelectorAll(".apa-individual-player span")[1].textContent)).size).toBe(5);
  const totals = rows.reduce(
    ([own, away], row) => {
      const [a, b] = row.querySelector(".apa-individual-score strong")!.textContent!.split("–").map(Number);
      return [own + a, away + b];
    },
    [0, 0],
  );
  expect(outlook.getByText(new RegExp(`Total: ${totals.join(" – ")}`))).toBeVisible();
});
test("strategy lineup selection updates workflow", async () => {
  const { user } = await setup();
  await user.click(section("Team outlook").getByRole("button", { name: "Select strategy lineup" }));
  expect(section("Match workflow").getByText(/Lineup selected/)).toBeVisible();
  expect(section("Team outlook").getByRole("button", { name: "Strategy lineup selected" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(section("Team outlook").getByText(/Selected lineup #/)).toBeVisible();
  expect(section("Team outlook").getByRole("button", { name: "Save strategy plan" })).toBeEnabled();
});
test("uncovered players explicitly show missing evidence", async () => {
  await setup();
  const suggestions = section("Matchup suggestions by player");
  expect(suggestions.getAllByText("No historical points evidence yet.")).toHaveLength(5);
});
test("evidence-backed player has additional opponent suggestions", async () => {
  const { user } = await setup();
  const suggestions = section("Matchup suggestions by player");
  await user.click(suggestions.getByText("2 more estimated opponents"));
  expect(suggestions.getByText("2 more estimated opponents").closest("details")).toHaveAttribute("open");
});
test("projection methodology explains prior and bonus exclusion", async () => {
  const { user } = await setup();
  await user.click(screen.getByText("How projections work"));
  expect(screen.getByText(/the prior is uniform over six legal score pairs/)).toBeVisible();
});
test("no historical evidence falls back to skill ranking", async () => {
  await setup({});
  expect(screen.queryByRole("heading", { name: "Recommended lineup" })).not.toBeInTheDocument();
  expect(screen.getByText(/Ranked by skill total/)).toBeVisible();
});
test("future evidence is excluded from projection", async () => {
  await setup({ a: { scores: [{ ...history.a.scores[0], starts_at: "2099-02-01" }] } });
  expect(screen.queryByRole("heading", { name: "Recommended lineup" })).not.toBeInTheDocument();
});
test("contradictory score evidence does not produce projection", async () => {
  await setup({ a: { scores: [{ ...history.a.scores[0], points: 0, opponent_points: 3 }] } });
  expect(screen.queryByRole("heading", { name: "Recommended lineup" })).not.toBeInTheDocument();
});
test("removing only evidence-backed player removes their suggestions", async () => {
  const { user } = await setup();
  await user.click(screen.getByRole("button", { name: "1. Preparation" }));
  await user.click(within(screen.getByRole("group", { name: "Own 1" })).getByRole("checkbox", { name: "Available" }));
  await user.click(screen.getByRole("button", { name: "Continue to matchup strategy" }));
  expect(section("Matchup suggestions by player").getAllByText("No historical points evidence yet.")).toHaveLength(5);
  expect(screen.queryByRole("heading", { name: "Recommended lineup" })).not.toBeInTheDocument();
  expect(screen.getByText(/Ranked by skill total/)).toBeVisible();
});

test("team outlook preview follows all six ranking strategies", async () => {
  const { user } = await setup();
  for (const [value, label] of [
    ["margin", "Highest projected margin"],
    ["upside", "Highest winning upside"],
    ["safe", "Best worst-case margin"],
    ["points", "Highest projected points"],
    ["win", "Highest win probability"],
    ["loss", "Lowest loss probability"],
  ]) {
    await user.selectOptions(ranking(), value);
    expect(section("Team outlook").getByRole("heading", { name: label + " · Pairing preview" })).toBeVisible();
    expect(section("Team outlook").getByText(/One most probable outcome path/)).toBeVisible();
  }
});

test("alternatives without any player score evidence remain selectable without a fabricated pairing", async () => {
  const { user } = await setup();
  const alternatives = section(/Compare alternative lineups/);
  await user.click(alternatives.getByRole("button", { name: "Show all 6 lineups" }));
  const unavailable = alternatives.getByText("Projection unavailable").closest("tr")!;
  expect(within(unavailable).getByRole("button", { name: "Select" })).toBeEnabled();
  expect(unavailable.querySelector("td[colspan='4']")).toHaveTextContent("Projection unavailable");
  expect(alternatives.getAllByText(/View full matchups/)).toHaveLength(5);
});
