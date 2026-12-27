import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import App from "../../app/javascript/apa/App.tsx";
import PoolApp from "../../app/javascript/pool/PoolApp.tsx";

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.apaTheme;
});

const member = { email: "synthetic@example.test", practiceOnly: false, admin: false, captainTools: false };
function apa(props: Partial<React.ComponentProps<typeof App>> = {}) {
  render(<MemoryRouter initialEntries={["/practice"]}><App {...member} {...props} /></MemoryRouter>);
  return userEvent.setup();
}

test("administration menu toggles and Escape restores trigger focus", async () => {
  const user = apa({ admin: true });
  const trigger = screen.getByRole("button", { name: "Administration" });
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  await user.click(trigger);
  const menu = screen.getByRole("navigation", { name: "Administration" });
  expect(within(menu).getByRole("link", { name: "Diagnostics" })).toBeVisible();
  await user.tab();
  await user.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("navigation", { name: "Administration" })).not.toBeInTheDocument();
});

test("clicking outside closes administration menu", async () => {
  const user = apa({ admin: true });
  const trigger = screen.getByRole("button", { name: "Administration" });
  await user.click(trigger);
  await user.click(screen.getByRole("heading", { name: "Practice has moved" }));
  expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("practice-only users are redirected away from captain routes", async () => {
  render(<MemoryRouter initialEntries={["/lineups"]}><App {...member} practiceOnly admin captainTools /></MemoryRouter>);
  expect(await screen.findByRole("heading", { name: "Practice has moved" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "Lineup Planner" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Administration" })).not.toBeInTheDocument();
});

test("pool theme persists and navigation updates the active page", async () => {
  localStorage.setItem("pool-color-theme", "dark");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ matches: [], practice_display_name: "Merk" }) }));
  const user = userEvent.setup();
  const props = { logoutPath: "/logout", logoutToken: "synthetic-token" };
  const view = render(<MemoryRouter initialEntries={["/settings"]}><PoolApp {...props} /></MemoryRouter>);
  await screen.findByLabelText("My default player name");
  await user.click(screen.getByRole("button", { name: "Switch to light mode" }));
  expect(document.documentElement.dataset.apaTheme).toBe("light");
  expect(localStorage.getItem("pool-color-theme")).toBe("light");
  await user.click(screen.getByRole("link", { name: "Play" }));
  expect(screen.getByRole("link", { name: "Play" })).toHaveAttribute("aria-current", "page");
  expect(await screen.findByRole("heading", { name: "New practice match" })).toBeVisible();
  view.unmount();
  render(<MemoryRouter initialEntries={["/settings"]}><PoolApp {...props} /></MemoryRouter>);
  expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeVisible();
  await screen.findByLabelText("My default player name");
});
