import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "../apa/App";
import { apaPageTitle } from "../apa/pageTitle";
import "../apa/application.css";

document.title = apaPageTitle(window.location.pathname);

const themeKey = "apa-color-theme";
const root = document.documentElement;
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
let preference: string | null | undefined;
try {
  preference = localStorage.getItem(themeKey);
} catch {}
if (preference === "light" || preference === "dark") {
  root.dataset.apaTheme = preference;
}
function currentTheme() {
  return root.dataset.apaTheme || (systemTheme.matches ? "dark" : "light");
}
function syncThemeButtons() {
  const dark = currentTheme() === "dark";
  document.querySelectorAll<HTMLElement>("[data-apa-theme-toggle]").forEach((button) => {
    const label = dark ? "Switch to light mode" : "Switch to dark mode";
    button.textContent = dark ? "☀" : "☾";
    button.setAttribute("aria-label", label);
    button.title = label;
  });
}
document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element) || !event.target.closest("[data-apa-theme-toggle]")) {
    return;
  }
  const next = currentTheme() === "dark" ? "light" : "dark";
  root.dataset.apaTheme = next;
  try {
    localStorage.setItem(themeKey, next);
  } catch {}
  syncThemeButtons();
});
systemTheme.addEventListener("change", syncThemeButtons);
new MutationObserver((records) => {
  if (
    records.some((record) =>
      [...record.addedNodes].some(
        (node) =>
          node instanceof Element &&
          (node.matches("[data-apa-theme-toggle]") || node.querySelector("[data-apa-theme-toggle]")),
      ),
    )
  ) {
    syncThemeButtons();
  }
}).observe(document.body, { childList: true, subtree: true });
syncThemeButtons();

const invitationToken = document.querySelector<HTMLInputElement>("#apa-invitation-token, #apa-password-reset-token");
if (invitationToken && window.location.hash) {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (token) {
    invitationToken.value = token;
  }
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

const element = document.getElementById("apa-root");
if (element) {
  createRoot(element).render(
    <BrowserRouter>
      <App
        practiceOnly={element.dataset.practiceOnly === "true"}
        captainTools={element.dataset.captainTools === "true"}
        admin={element.dataset.admin === "true"}
        email={element.dataset.email}
      />
    </BrowserRouter>,
  );
}
