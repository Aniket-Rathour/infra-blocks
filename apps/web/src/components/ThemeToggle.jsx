import { useRef } from "react";
import { toggleTheme, useTheme } from "../lib/theme.js";
import "./ThemeToggle.css";

// A sun that folds into a moon. The rays spin away, a bite takes the sun.
export default function ThemeToggle({ wide }) {
  const theme = useTheme();
  const ref = useRef(null);
  const dark = theme === "dark";
  return (
    <button
      ref={ref}
      className={"theme-toggle" + (wide ? " wide" : "") + (dark ? " dark" : "")}
      onClick={() => toggleTheme(ref.current)}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={dark}
      title={dark ? "Light mode" : "Dark mode"}
    >
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
        <defs>
          <mask id="tt-bite">
            <rect width="24" height="24" fill="#fff" />
            <circle className="tt-cut" cx="24" cy="2" r="6" fill="#000" />
          </mask>
        </defs>
        <circle className="tt-core" cx="12" cy="12" r="5" mask="url(#tt-bite)" fill="currentColor" />
        <g className="tt-rays" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <path key={a} d="M12 1.8v2.4" transform={"rotate(" + a + " 12 12)"} />
          ))}
        </g>
      </svg>
      {wide && <span>{dark ? "Light mode" : "Dark mode"}</span>}
    </button>
  );
}
