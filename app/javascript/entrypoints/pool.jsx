import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import PoolApp from "../pool/PoolApp";
import "../apa/application.css";

const element = document.getElementById("pool-root");
if (element) createRoot(element).render(<BrowserRouter><PoolApp logoutPath={element.dataset.logoutPath} logoutToken={element.dataset.logoutToken} /></BrowserRouter>);
