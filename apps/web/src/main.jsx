import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App.jsx";
import "./dark.css";

// Old links look like "/#/blocks/retry-backoff"; show them as "/blocks/retry-backoff"
if (window.location.hash.startsWith("#/")) window.history.replaceState(null, "", window.location.hash.slice(1));

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
