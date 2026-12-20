import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "../apa/App";
import "../apa/application.css";

const invitationToken = document.getElementById("apa-invitation-token");
if (invitationToken && window.location.hash) {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (token) invitationToken.value = token;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

const element = document.getElementById("apa-root");
if (element) {
  createRoot(element).render(
    <BrowserRouter><App configuredConnection={element.dataset.configuredConnection === "true"} email={element.dataset.email} temporaryConnection={element.dataset.temporaryConnection === "true"} temporaryRoster={element.dataset.temporaryRoster === "true"} /></BrowserRouter>
  );
}
