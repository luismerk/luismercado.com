import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "../components/App";
import "../styles/application.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Missing public site root element.");
}
const root = createRoot(container);

root.render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
