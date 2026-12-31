import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { test, expect } from "vitest";
import TeamPredictionReplayPanel from "../../app/javascript/apa/TeamPredictionReplayPanel";
import type { EvidenceMap } from "../../app/javascript/types/apa.ts";

test("team replay shows matched model metrics and empty date-filtered results without fabricated forecasts", async () => {
  const sample: EvidenceMap = {
    match: {
      scores: Array.from({ length: 5 }, (_, i) => ({
        external_id: String(i),
        match_external_id: "match",
        match_position: i + 1,
        starts_at: "2020-01-01T00:00:00Z",
        team_external_id: "A",
        opponent_team_external_id: "B",
        alias_external_id: "a" + i,
        opponent_alias_external_id: "b" + i,
        skill_level: 3,
        opponent_skill_level: 3,
        points: 2,
        opponent_points: 1,
        won: true,
      })),
    },
  };
  const user = userEvent.setup();
  render(<TeamPredictionReplayPanel history={sample} />);
  await user.click(screen.getByRole("button", { name: "Run team replay" }));
  expect(screen.getByRole("status")).toHaveTextContent("1 of 1 eligible complete team matches");
  expect(screen.getByText("Current skill-conditioned model")).toBeVisible();
  expect(screen.getByText("Neutral")).toBeVisible();
  expect(screen.getAllByRole("table")).toHaveLength(2);
  expect(within(screen.getAllByRole("table")[1]).getAllByRole("row")).toHaveLength(11);
  await user.type(screen.getByLabelText("Evaluate matches after (optional, UTC)"), "2021-01-01");
  await user.click(screen.getByRole("button", { name: "Run team replay" }));
  expect(screen.getByText("No complete team matches in this evaluation period.")).toBeVisible();
});
