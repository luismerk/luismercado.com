import "@testing-library/jest-dom/vitest";
import { test, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../../app/javascript/components/App";

test("public site displays the home page and navigates to a placeholder route", () => {
  render(<MemoryRouter><App /></MemoryRouter>);
  expect(screen.getByRole("heading", {name: "Hi, I’m Luis."})).toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", {name: "Physics"}));
  expect(screen.getByRole("heading", {name: "Physics"})).toBeInTheDocument();
  expect(screen.getByText("Content coming soon.")).toBeInTheDocument();
});

test("public navigation toggles and closes on Escape or route selection", () => {
  render(<MemoryRouter><App /></MemoryRouter>);
  const toggle = screen.getByRole("button", {name: "Toggle navigation"});
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  fireEvent.keyDown(window, {key: "Escape"});
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole("link", {name: "Software"}));
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByRole("heading", {name: "Software Engineering"})).toBeInTheDocument();
});
