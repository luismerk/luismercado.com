import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import PoolApp from "../pool/PoolApp";
import "../apa/application.css";

const invitationToken = document.getElementById("apa-invitation-token");
if (invitationToken && window.location.hash) {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (token) invitationToken.value = token;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

const element = document.getElementById("pool-root");
if (element) createRoot(element).render(<BrowserRouter><PoolApp admin={element.dataset.admin === "true"} logoutPath={element.dataset.logoutPath} logoutToken={element.dataset.logoutToken} /></BrowserRouter>);
