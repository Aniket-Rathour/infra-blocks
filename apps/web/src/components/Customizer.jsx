import { choiceOf } from "../lib/patch.js";
import "./Customizer.css";

// The controls a block's admin defined: toggles and selects. Each change is
// reported up; the page turns the chosen patches into code.
export function OptionControl({ option, value, onChange, lang }) {
  const cur = choiceOf(option, { [option.id]: value });
  const has = (c) => !lang || (option.patches?.[lang]?.[c.id] || []).length > 0 || c.id === option.default;
  if (option.type === "toggle") {
    const on = cur === "on";
    return (
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className={"cz-switch" + (on ? " on" : "")}
        onClick={() => onChange(on ? "off" : "on")}
      >
        <i aria-hidden="true" />
        <span className="mono">{on ? "On" : "Off"}</span>
      </button>
    );
  }
  return (
    <div className="cz-seg" role="radiogroup" aria-label={option.label}>
      {option.choices.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={cur === c.id}
          className={cur === c.id ? "on" : ""}
          disabled={!has(c)}
          title={has(c) ? undefined : "Not available in " + lang}
          onClick={() => onChange(c.id)}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}

const same = (block, a, b) => block.options.every((o) => choiceOf(o, a) === choiceOf(o, b));

const hasEffect = (o, lang) => o.choices.some((c) => c.id !== o.default && (o.patches?.[lang]?.[c.id] || []).length > 0);

export default function Customizer({ block, lang, values, onChange, onReset, onPreset, changed, side }) {
  const opts = block.options;
  const presets = block.presets || [];
  return (
    <section className={"cz mac" + (side ? " cz-side" : "")} aria-label="Customize this block">
      <header className="cz-head">
        <div>
          <p className="eyebrow">Make it yours</p>
          <h2>
            Customize <i>the code.</i>
          </h2>
        </div>
        <div className="cz-langs" role="tablist" aria-label="Language">
          {block.languages.map((l) => (
            <button key={l} role="tab" aria-selected={l === lang} className={l === lang ? "on" : ""} onClick={() => onChange(null, null, l)}>
              {l}
            </button>
          ))}
        </div>
      </header>

      {opts.length > 0 && presets.length > 0 && onPreset && (
        <div className="cz-presets" role="group" aria-label="Presets">
          <span className="mono">Start from</span>
          <button className={changed === 0 ? "on" : ""} aria-pressed={changed === 0} onClick={onReset}>
            Defaults
          </button>
          {presets.map((p) => {
            const on = same(block, values, p.values);
            return (
              <button key={p.id} className={on ? "on" : ""} aria-pressed={on} onClick={() => onPreset(p.values)}>
                {p.label}
              </button>
            );
          })}
        </div>
      )}

      {opts.length ? (
        <>
          <ul className="cz-grid">
            {opts.map((o) => (
              <li key={o.id} className={"cz-opt" + (choiceOf(o, values) !== o.default ? " changed" : "")}>
                <div className="cz-opt-text">
                  <b>{o.label}</b>
                  {o.help && <small>{o.help}</small>}
                  {!hasEffect(o, lang) && <small className="cz-warn mono">No difference in {lang}</small>}
                </div>
                <OptionControl option={o} value={values[o.id]} lang={lang} onChange={(c) => onChange(o.id, c)} />
              </li>
            ))}
          </ul>
          <footer className="cz-foot mono">
            <span>{changed ? changed + (changed === 1 ? " option changed" : " options changed") : "Defaults"}</span>
            {changed > 0 && (
              <button type="button" onClick={onReset}>
                Reset ↺
              </button>
            )}
          </footer>
        </>
      ) : (
        <p className="cz-none">This block has no options. Pick a language and copy it as it is.</p>
      )}
    </section>
  );
}
