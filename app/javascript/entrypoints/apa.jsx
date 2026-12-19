import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "../apa/App";
import "../apa/application.css";

const element = document.getElementById("apa-root");
if (element) {
  createRoot(element).render(
    <BrowserRouter><App email={element.dataset.email} /></BrowserRouter>
  );
}
