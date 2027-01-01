import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import PoolApp from "../pool/PoolApp";
import "../apa/application.css";

type Theme = "dark" | "light";
function applyTheme(theme: Theme) {
  document.documentElement.dataset.apaTheme = theme;
  document.querySelectorAll("[data-pool-theme-toggle]").forEach((button) => {
    button.textContent = theme === "dark" ? "☀" : "☾";
    button.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
  });
}
let theme: Theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
try {
  const saved = localStorage.getItem("pool-color-theme");
  if (saved === "dark" || saved === "light") {
    theme = saved;
  }
} catch {}
applyTheme(theme);
document.querySelectorAll("[data-pool-theme-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme(theme);
    try {
      localStorage.setItem("pool-color-theme", theme);
    } catch {}
  });
});

const invitationToken = document.querySelector<HTMLInputElement>("#apa-invitation-token, #apa-password-reset-token");
if (invitationToken && window.location.hash) {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (token) {
    invitationToken.value = token;
  }
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

const element = document.getElementById("pool-root");
if (element) {
  createRoot(element).render(
    <BrowserRouter>
      <PoolApp
        admin={element.dataset.admin === "true"}
        logoutPath={element.dataset.logoutPath}
        logoutToken={element.dataset.logoutToken}
      />
    </BrowserRouter>,
  );
}
