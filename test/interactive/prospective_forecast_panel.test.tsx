import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import ProspectiveForecastPanel from "../../app/javascript/apa/ProspectiveForecastPanel";

test("shows disabled collection and empty state", () => {
  render(<ProspectiveForecastPanel report={{ enabled: false, total: 0, forecasts: [] }} />);
  expect(screen.getByText("Disabled")).toBeTruthy();
  expect(screen.getByText("No prospective forecasts captured yet.")).toBeTruthy();
});

test("shows captured forecast probabilities and version", () => {
  render(<ProspectiveForecastPanel report={{ enabled: true, total: 1, forecasts: [{
    id: 1, team_external_id: "101", opponent_team_external_id: "102", match_external_id: "301",
    captured_at: "2026-12-31T12:00:00Z", scheduled_start_at: "2027-01-01T00:00:00Z",
    model_version: "v1", strategy: "points", lineup_approach: "best", allow_conditional: false,
    win_probability: 0.6, tie_probability: 0.1, loss_probability: 0.3,
  }] }} />);
  expect(screen.getByText("Enabled")).toBeTruthy();
  expect(screen.getByText("60.0%")).toBeTruthy();
  expect(screen.getByText("v1 · points / best")).toBeTruthy();
});
