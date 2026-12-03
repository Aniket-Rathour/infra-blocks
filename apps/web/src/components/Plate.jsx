import { useTheme } from "../lib/theme.js";
import "./Plate.css";

// Tiny original prints in the spirit of black-and-white posters, one per page.
// Ink on paper in light mode, chalk on black in dark mode.
const PLATES = {
  reach: "Pl. 01 · Reach",
  fog: "Pl. 02 · Still water",
  flock: "Pl. 03 · Lift-off",
  chart: "Pl. 04 · Star chart",
  press: "Pl. 05 · Late edition",
};

export default function Plate({ name }) {
  const theme = useTheme();
  if (!PLATES[name]) return null;
  return (
    <figure className="plate" aria-hidden="true">
      <img src={"/plates/" + name + "-" + theme + ".webp"} alt="" width="240" height="300" loading="lazy" decoding="async" draggable="false" />
      <figcaption className="mono">{PLATES[name]}</figcaption>
    </figure>
  );
}
