import { useTheme } from "../lib/theme.js";
import "./Plate.css";

// Small original prints in the spirit of black-and-white posters, one per page.
// They sit faintly in the background, like a print showing through the paper:
// ink in light mode, chalk in dark mode.
const PLATES = {
  reach: "Pl. 01 · Reach",
  fog: "Pl. 02 · Still water",
  flock: "Pl. 03 · Lift-off",
  chart: "Pl. 04 · Star chart",
  press: "Pl. 05 · Late edition",
};

export default function Plate({ name, className = "" }) {
  const theme = useTheme();
  if (!PLATES[name]) return null;
  return (
    <div className={"plate " + className} aria-hidden="true">
      <img src={"/plates/" + name + "-" + theme + ".webp"} alt="" width="240" height="300" loading="lazy" decoding="async" draggable="false" />
      <span className="mono">{PLATES[name]}</span>
    </div>
  );
}
