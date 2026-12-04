import React from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App.jsx";
import "./dark.css";

// "/admin" typed as a normal path becomes the hash route the app reads
// (the old "/aniket/admin" address still works and lands in the same place)
const m = window.location.pathname.match(/^(.*?)\/(?:aniket\/)?(admin(?:\/.*)?)$/);
if (m) window.history.replaceState(null, "", (m[1] || "") + "/#/" + m[2].replace(/\/$/, ""));

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
