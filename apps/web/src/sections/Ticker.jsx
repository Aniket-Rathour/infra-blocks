import "./Ticker.css";

const ITEMS = [
  "Auth",
  "Security",
  "Reliability",
  "Observability",
  "Go",
  "TypeScript",
  "Tests included",
  "No hidden dependencies",
  "Copy or download",
];

// One short line of facts, a single scroll's worth of height.
export default function Ticker() {
  const row = ITEMS.concat(ITEMS);
  return (
    <div className="ticker" aria-label="What is in every block">
      <div className="ticker-track mono" aria-hidden="true">
        {row.map((t, i) => (
          <span key={i}>
            {t}
            <i>+</i>
          </span>
        ))}
      </div>
    </div>
  );
}
