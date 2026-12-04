import { useEffect, useMemo, useRef, useState } from "react";
import BlockCard from "../../components/BlockCard.jsx";
import BlockPage from "../BlockPage.jsx";
import CodeEditor from "../../components/CodeEditor.jsx";
import FileExplorer from "../../components/FileExplorer.jsx";
import FolderEditor from "./FolderEditor.jsx";
import { entriesOf, isFolder } from "../../lib/files.js";
import Customizer from "../../components/Customizer.jsx";
import Page from "../../components/Page.jsx";
import { toast } from "../../components/Toast.jsx";
import { CodeLines } from "../../lib/highlight.jsx";
import { categoriesOf, codeFor, LANGUAGES, normalize, variantOf } from "../../data/blocks.js";
import { applyHunks, choiceOf, hunksFor, hunksFromText, previewText, rebaseHunks, stat } from "../../lib/patch.js";
import { mustReview, useMe } from "../../lib/auth.js";
import { ADMIN, availableLanguages, clone, defaultFile, diffRows, emptyBlock, newOption, nextVersion, slug, starter, validate } from "../../lib/admin.js";
import { actions, rawBlock, useAllBlocks } from "../../lib/store.js";
import { go, Link } from "../../lib/route.jsx";
import NotFound from "../NotFound.jsx";
import { Changes } from "./Review.jsx";
import "./admin.css";

const TABS = [
  ["details", "Details"],
  ["code", "Code"],
  ["options", "Options"],
  ["presets", "Presets"],
  ["preview", "Preview"],
  ["history", "History"],
];

const strip = (x) => {
  const { history, ...rest } = x; // eslint-disable-line no-unused-vars
  return rest;
};
const when = (iso) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const tabSize = (lang) => (lang === "Go" ? "\t" : lang === "Python" || lang === "Rust" || lang === "Kotlin" || lang === "Swift" || lang === "Java" || lang === "C#" ? "    " : "  ");

export function Field({ label, hint, children, wide }) {
  return (
    <label className={"field" + (wide ? " wide" : "")}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

// ---------------------------------------------------------------- details

// An id the author can type freely: it commits as soon as it is valid, may be
// emptied while retyping, and snaps back to the last good value on blur.
export function IdInput({ value, onCommit, taken, className, ...rest }) {
  const [text, setText] = useState(value);
  const ref = useRef(null);
  useEffect(() => {
    if (document.activeElement !== ref.current) setText(value);
  }, [value]);
  return (
    <input
      {...rest}
      ref={ref}
      className={className}
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const v = slug(raw);
        if (v && v !== value && !(taken && taken(v))) onCommit(v);
      }}
      onBlur={() => setText(value)}
    />
  );
}

// A text box that suggests what the site already uses (categories, tags).
export function Combo({ value, onChange, options, placeholder }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const q = value.trim().toLowerCase();
  const list = options.filter((o) => !typed || !q || o.name.toLowerCase().includes(q));
  return (
    <div className="ed-combo">
      <input
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        onChange={(e) => {
          onChange(e.target.value);
          setTyped(true);
          setOpen(true);
        }}
        onFocus={() => {
          setTyped(false);
          setOpen(true);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter" && open && typed && list[0]) {
            e.preventDefault();
            onChange(list[0].name);
            setOpen(false);
          }
        }}
      />
      <button type="button" className="ed-combo-btn" tabIndex={-1} aria-label="Show categories" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}>
        ▾
      </button>
      {open && list.length > 0 && (
        <ul className="ed-pop" role="listbox">
          {list.map((o) => (
            <li key={o.name}>
              <button
                type="button"
                role="option"
                aria-selected={o.name === value}
                className={o.name === value ? "on" : ""}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(o.name);
                  setOpen(false);
                }}
              >
                {o.name}
                <small className="mono">{o.count} {o.count === 1 ? "block" : "blocks"}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Tags as chips. Type and press Enter or comma, or pick from the tags already on the site.
export function TagInput({ tags, onChange, options }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const clean = (t) => t.trim().toLowerCase().replace(/\s+/g, "-");
  const add = (t) => {
    const v = clean(t);
    if (v && !tags.includes(v)) onChange([...tags, v]);
    setText("");
  };
  const q = clean(text);
  const list = options.filter((o) => !tags.includes(o.name) && (!q || o.name.includes(q))).slice(0, 14);
  return (
    <div className="ed-tags">
      <div className="ed-tagbox" onClick={(e) => e.currentTarget.querySelector("input").focus()}>
        {tags.map((t) => (
          <span key={t} className="ed-chip mono">
            {t}
            <button type="button" aria-label={"Remove " + t} onClick={() => onChange(tags.filter((x) => x !== t))}>
              ×
            </button>
          </span>
        ))}
        <input
          value={text}
          placeholder={tags.length ? "add another…" : "http, middleware, resilience"}
          autoComplete="off"
          onChange={(e) => {
            const v = e.target.value;
            if (v.includes(",")) {
              v.split(",").forEach((p, i, a) => (i < a.length - 1 ? add(p) : setText(p)));
            } else setText(v);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            if (text.trim()) add(text);
            setTimeout(() => setOpen(false), 120);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (text.trim()) add(text);
            } else if (e.key === "Backspace" && !text && tags.length) onChange(tags.slice(0, -1));
            else if (e.key === "Escape") setOpen(false);
          }}
        />
      </div>
      {open && list.length > 0 && (
        <div className="ed-sugg">
          <span className="mono">Already on the site</span>
          {list.map((o) => (
            <button key={o.name} type="button" className="ed-chip mono add" onMouseDown={(e) => e.preventDefault()} onClick={() => add(o.name)}>
              + {o.name}
              <small>{o.count}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Details({ d, set, isNew, lockSlug, setLockSlug, all }) {
  const count = (list) => {
    const m = new Map();
    list.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
    return [...m].map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };
  const catOptions = count(all.map((b) => b.category).filter(Boolean));
  const tagOptions = count(all.flatMap((b) => b.tags || []));
  return (
    <div className="ed-pane ed-details">
      <div className="ed-cols">
        <Field label="Title" hint="What people see. Two or three words.">
          <input
            value={d.title}
            placeholder="Retry with backoff"
            onChange={(e) => {
              const title = e.target.value;
              set((x) => ({ ...x, title, id: lockSlug ? x.id : slug(title) }));
            }}
          />
        </Field>
        <Field label="Slug" hint={isNew ? "The address and the install name. Fixed once saved." : "Fixed, so links and installs keep working."}>
          <input
            value={d.id}
            disabled={!isNew}
            placeholder="retry-backoff"
            onChange={(e) => {
              setLockSlug(true);
              set((x) => ({ ...x, id: slug(e.target.value) }));
            }}
          />
        </Field>
        <div className="field">
          <span>Category</span>
          <Combo value={d.category} options={catOptions} placeholder="Pick one, or type a new one" onChange={(category) => set((x) => ({ ...x, category }))} />
          <small>Click the box to see the categories already on the site.</small>
        </div>
        <div className="field">
          <span>Tags</span>
          <TagInput tags={d.tags} options={tagOptions} onChange={(tags) => set((x) => ({ ...x, tags }))} />
          <small>Enter or comma adds a tag. Click one below to reuse it. Helps search.</small>
        </div>
      </div>
      <Field label="Summary" hint={d.note.length + " / 120 · the line under the title on cards"}>
        <input value={d.note} onChange={(e) => set((x) => ({ ...x, note: e.target.value }))} placeholder="Backoff between attempts, then give up cleanly." />
      </Field>
      <Field label="Description" hint="A short paragraph for the block page.">
        <textarea rows={4} value={d.about} onChange={(e) => set((x) => ({ ...x, about: e.target.value }))} />
      </Field>
      <div className="ed-cols">
        <Field label="Depends on" hint="Packages or “none”.">
          <input value={d.deps} onChange={(e) => set((x) => ({ ...x, deps: e.target.value }))} />
        </Field>
        <Field label="License">
          <select value={d.license} onChange={(e) => set((x) => ({ ...x, license: e.target.value }))}>
            {["MIT", "Apache-2.0", "BSD-3-Clause", "ISC", "Unlicense"].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </Field>
      </div>

      <div className="ed-notes">
        <span className="ed-sub mono">Notes & trade-offs</span>
        {d.notes.map((n, i) => (
          <div className="ed-note" key={i}>
            <input
              value={n}
              placeholder="One thing worth knowing…"
              aria-label={"Note " + (i + 1)}
              onChange={(e) => set((x) => ({ ...x, notes: x.notes.map((v, k) => (k === i ? e.target.value : v)) }))}
            />
            <button className="ad-ic danger" aria-label="Remove note" onClick={() => set((x) => ({ ...x, notes: x.notes.filter((_, k) => k !== i) }))}>
              ×
            </button>
          </div>
        ))}
        <button className="btn btn-line ed-add" onClick={() => set((x) => ({ ...x, notes: [...x.notes, ""] }))}>
          Add a note +
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- code

function CodeTab({ d, set, lang, setLang }) {
  const [file, setFile] = useState("code");
  const last = useRef(0);
  const v = d.variants[lang];
  const free = availableLanguages(d);

  const setVariant = (patch) => set((x) => ({ ...x, variants: { ...x.variants, [lang]: { ...x.variants[lang], ...patch } } }));

  // editing the main code moves every option patch with it
  const editMain = (text) =>
    set((x) => {
      const old = x.variants[lang].code;
      let dropped = 0;
      const options = x.options.map((o) => {
        const cur = o.patches?.[lang];
        if (!cur) return o;
        const next = {};
        Object.entries(cur).forEach(([c, hunks]) => {
          const r = rebaseHunks(old, text, hunks);
          dropped += r.dropped;
          next[c] = r.hunks;
        });
        return { ...o, patches: { ...o.patches, [lang]: next } };
      });
      if (dropped && Date.now() - last.current > 4000) {
        last.current = Date.now();
        setTimeout(() => toast("An option lost its place", { sub: "You edited lines it changed. Check the Options tab.", icon: "!" }), 0);
      }
      return { ...x, options, variants: { ...x.variants, [lang]: { ...x.variants[lang], code: text } } };
    });

  const addLang = (l) => {
    if (!l) return;
    set((x) => ({
      ...x,
      languages: [...x.languages, l],
      variants: { ...x.variants, [l]: { filename: defaultFile(l, x.id), code: starter(l, x.title), usage: "", tests: "" } },
    }));
    setLang(l);
    setFile("code");
  };

  const removeLang = () => {
    if (d.languages.length < 2) return toast("A block needs at least one language", { icon: "!" });
    if (!window.confirm("Remove " + lang + " and every option edit made for it?")) return;
    const rest = d.languages.filter((l) => l !== lang);
    set((x) => {
      const variants = { ...x.variants };
      delete variants[lang];
      return {
        ...x,
        languages: rest,
        variants,
        options: x.options.map((o) => {
          const patches = { ...o.patches };
          delete patches[lang];
          return { ...o, patches };
        }),
      };
    });
    setLang(rest[0]);
  };

  const makeMain = () => set((x) => ({ ...x, languages: [lang, ...x.languages.filter((l) => l !== lang)] }));

  const value = v ? v[file] : "";
  return (
    <div className="ed-pane">
      <div className="ed-langbar">
        <div className="cz-langs" role="tablist" aria-label="Language">
          {d.languages.map((l, i) => (
            <button key={l} role="tab" aria-selected={l === lang} className={l === lang ? "on" : ""} onClick={() => setLang(l)}>
              {l}
              {i === 0 && <sup className="mono">main</sup>}
            </button>
          ))}
        </div>
        {free.length > 0 && (
          <select className="ed-addlang" value="" aria-label="Add a language" onChange={(e) => addLang(e.target.value)}>
            <option value="">+ Add language</option>
            {free.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        )}
        <span className="ed-spacer" />
        {d.languages[0] !== lang && (
          <button className="btn btn-line" onClick={makeMain}>
            Make main
          </button>
        )}
        <button className="btn btn-line" onClick={removeLang}>
          Remove {lang}
        </button>
      </div>

      {v && (
        <>
          <div className="ed-filerow">
            <Field label="File name" hint="What the visitor's file is called.">
              <input value={v.filename} onChange={(e) => setVariant({ filename: e.target.value.trim() })} />
            </Field>
            <div className="ed-files" role="tablist" aria-label="File">
              {[
                ["code", "Main code"],
                ["usage", "Usage"],
                ["tests", "Tests"],
                ["files", "Files"],
              ].map(([k, l]) => (
                <button key={k} role="tab" aria-selected={file === k} className={file === k ? "on" : ""} onClick={() => setFile(k)}>
                  {l}
                  {k === "files" ? <sup className="mono">{(v.files || []).length || "+"}</sup> : k !== "code" && !v[k].trim() && <i className="ed-dot" title="Empty" />}
                </button>
              ))}
            </div>
          </div>
          {file === "files" ? (
            <FolderEditor key={lang} files={v.files || []} main={v.filename} tab={tabSize(lang)} onChange={(files) => setVariant({ files })} />
          ) : (
          <CodeEditor
            key={lang + file}
            value={value}
            onChange={(t) => (file === "code" ? editMain(t) : setVariant({ [file]: t }))}
            tab={tabSize(lang)}
            rows={28}
            label={file === "code" ? "The main version. Options change this." : file === "usage" ? "A short example of using it" : "A test that proves it works"}
            placeholder="Paste or write code here…"
          />
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- options

function OptionsTab({ d, set, lang, setLang }) {
  const [sel, setSel] = useState(d.options[0]?.id || null);
  const [choiceId, setChoiceId] = useState(null);
  const o = d.options.find((x) => x.id === sel) || d.options[0] || null;
  const ch = o ? o.choices.find((c) => c.id === choiceId) || o.choices.find((c) => c.id !== o.default) || o.choices[0] : null;

  const update = (patch) => set((x) => ({ ...x, options: x.options.map((v) => (v.id === o.id ? { ...v, ...patch } : v)) }));

  const add = (type) => {
    const n = newOption(type, d.options.map((x) => x.id));
    set((x) => ({ ...x, options: [...x.options, n] }));
    setSel(n.id);
    setChoiceId(null);
  };
  const remove = () => {
    if (!window.confirm("Delete “" + o.label + "” and its code changes?")) return;
    set((x) => ({
      ...x,
      options: x.options.filter((v) => v.id !== o.id),
      presets: (x.presets || []).map((p) => ({ ...p, values: Object.fromEntries(Object.entries(p.values || {}).filter(([k]) => k !== o.id)) })),
    }));
    setSel(null);
  };
  const move = (dir) =>
    set((x) => {
      const i = x.options.findIndex((v) => v.id === o.id);
      const j = i + dir;
      if (j < 0 || j >= x.options.length) return x;
      const next = [...x.options];
      [next[i], next[j]] = [next[j], next[i]];
      return { ...x, options: next };
    });

  const rename = (id) => {
    // keep the patches attached when the id changes
    const clean = slug(id);
    set((x) => ({
      ...x,
      options: x.options.map((v) => (v.id === o.id ? { ...v, id: clean } : v)),
      presets: (x.presets || []).map((p) => ({ ...p, values: Object.fromEntries(Object.entries(p.values || {}).map(([k, v]) => [k === o.id ? clean : k, v])) })),
    }));
    setSel(clean);
  };

  const setChoice = (cid, patch) =>
    update({
      choices: o.choices.map((c) => (c.id === cid ? { ...c, ...patch } : c)),
      ...(patch.id && patch.id !== cid
        ? {
            default: o.default === cid ? patch.id : o.default,
            patches: Object.fromEntries(
              Object.entries(o.patches || {}).map(([l, byChoice]) => [l, Object.fromEntries(Object.entries(byChoice).map(([k, h]) => [k === cid ? patch.id : k, h]))]),
            ),
          }
        : {}),
    });

  const addChoice = () => {
    let n = o.choices.length + 1;
    while (o.choices.some((c) => c.id === "choice-" + n)) n++;
    update({ choices: [...o.choices, { id: "choice-" + n, label: "Choice " + n }] });
  };
  const removeChoice = (cid) => {
    if (o.choices.length <= 2) return;
    const rest = o.choices.filter((c) => c.id !== cid);
    const patches = Object.fromEntries(Object.entries(o.patches || {}).map(([l, m]) => [l, Object.fromEntries(Object.entries(m).filter(([k]) => k !== cid))]));
    update({ choices: rest, default: o.default === cid ? rest[0].id : o.default, patches });
  };

  const base = d.variants[lang]?.code || "";
  const hunks = o && ch ? hunksFor(o, lang, ch.id) : [];
  const text = previewText(base, hunks);
  const marks = applyHunks(base.split("\n"), hunks).added;
  const s = stat(hunks);

  const setPatch = (t) => {
    const next = hunksFromText(base, t);
    update({ patches: { ...o.patches, [lang]: { ...(o.patches?.[lang] || {}), [ch.id]: next } } });
  };

  return (
    <div className="ed-pane ed-opts">
      <aside className="ed-optlist">
        <p className="ed-sub mono">Options · {d.options.length}</p>
        <ul>
          {d.options.map((x) => (
            <li key={x.id}>
              <button className={x.id === o?.id ? "on" : ""} onClick={() => (setSel(x.id), setChoiceId(null))}>
                <b>{x.label || "Untitled"}</b>
                <small className="mono">{x.type === "toggle" ? "toggle" : x.choices.length + " choices"}</small>
              </button>
            </li>
          ))}
        </ul>
        <div className="ed-addrow">
          <button className="btn btn-line" onClick={() => add("toggle")}>
            + Toggle
          </button>
          <button className="btn btn-line" onClick={() => add("select")}>
            + Choice
          </button>
        </div>
        <details className="ed-explain" open={!d.options.length}>
          <summary>Toggle or choice?</summary>
          <div className="ed-ex">
            <b>Toggle</b>
            <p>
              A switch with two states, on and off. Use it for something you add or leave out, like <i>Add jitter</i>. You write the code lines it adds.
            </p>
            <span className="ed-ex-demo" aria-hidden="true">
              <i className="sw" />
              Add jitter
            </span>
          </div>
          <div className="ed-ex">
            <b>Choice</b>
            <p>
              A pick of one from a list, like <i>Backoff: Exponential / Linear / Fixed</i>. Each pick has its own version of the code, and one is the default.
            </p>
            <span className="ed-ex-demo" aria-hidden="true">
              <i className="seg">
                <u className="on">Exponential</u>
                <u>Linear</u>
                <u>Fixed</u>
              </i>
            </span>
          </div>
          <p className="ed-hint">Visitors flip these above the code, and the code changes as they do.</p>
        </details>
      </aside>

      {!o ? (
        <div className="ed-empty">
          <h3>No options yet.</h3>
          <p>Add a toggle or a choice on the left, then edit the code for it. Visitors will see it above the code.</p>
        </div>
      ) : (
        <div className="ed-optedit">
          <div className="ed-optbar">
            <Field label="Label" hint="What visitors read.">
              <input
                value={o.label}
                onChange={(e) => {
                  const label = e.target.value;
                  const auto = o.id === slug(o.label) || /^(toggle|choice)-\d+$/.test(o.id);
                  update({ label });
                  if (auto && slug(label)) {
                    const id = slug(label);
                    if (!d.options.some((x) => x.id === id && x !== o)) rename(id);
                  }
                }}
              />
            </Field>
            <Field label="Id" hint="Used in the URL and the CLI.">
              <IdInput value={o.id} aria-label="Option id" taken={(v) => d.options.some((x) => x !== o && x.id === v)} onCommit={rename} />
            </Field>
            <span className="ed-optbtns">
              <button className="ad-ic" onClick={() => move(-1)} aria-label="Move up" title="Move up">
                ↑
              </button>
              <button className="ad-ic" onClick={() => move(1)} aria-label="Move down" title="Move down">
                ↓
              </button>
              <button className="ad-ic danger" onClick={remove} aria-label="Delete option" title="Delete option">
                ×
              </button>
            </span>
          </div>
          <Field label="Help text" hint="One sentence on what it does and why.">
            <input value={o.help || ""} onChange={(e) => update({ help: e.target.value })} />
          </Field>

          {o.type === "toggle" ? (
            <label className="ed-check">
              <input type="checkbox" checked={o.default === "on"} onChange={(e) => update({ default: e.target.checked ? "on" : "off" })} />
              <span>On by default</span>
            </label>
          ) : (
            <div className="ed-choices">
              <span className="ed-sub mono">Choices · the dot marks the default</span>
              {o.choices.map((c, ci) => (
                <div className="ed-choice" key={ci}>
                  <button className={"ed-radio" + (o.default === c.id ? " on" : "")} role="radio" aria-checked={o.default === c.id} aria-label={"Default: " + c.label} onClick={() => update({ default: c.id })} />
                  <input value={c.label} aria-label="Choice label" onChange={(e) => setChoice(c.id, { label: e.target.value })} />
                  <IdInput className="mono" value={c.id} aria-label="Choice id" taken={(v) => o.choices.some((x) => x !== c && x.id === v)} onCommit={(v) => setChoice(c.id, { id: v })} />
                  <button className="ad-ic danger" disabled={o.choices.length <= 2} onClick={() => removeChoice(c.id)} aria-label="Remove choice">
                    ×
                  </button>
                </div>
              ))}
              <button className="btn btn-line ed-add" onClick={addChoice}>
                Add a choice +
              </button>
            </div>
          )}

          <div className="ed-patch">
            <div className="ed-patchhead">
              <div>
                <span className="ed-sub mono">What it changes</span>
                <p className="ed-hint">Edit the code below the way it should look with this choice picked. Only your edits are saved, so it follows the main code.</p>
              </div>
            </div>
            <div className="ed-patchbar">
              <div className="cz-langs" role="tablist" aria-label="Language">
                {d.languages.map((l) => (
                  <button key={l} role="tab" aria-selected={l === lang} className={l === lang ? "on" : ""} onClick={() => setLang(l)}>
                    {l}
                    {o.choices.some((c) => c.id !== o.default && !hunksFor(o, l, c.id).length) && <i className="ed-dot" title="Some choices change nothing here" />}
                  </button>
                ))}
              </div>
              <div className="cz-seg" role="tablist" aria-label="Choice">
                {o.choices.map((c) => (
                  <button key={c.id} role="tab" aria-selected={c.id === ch.id} className={c.id === ch.id ? "on" : ""} onClick={() => setChoiceId(c.id)}>
                    {c.label || c.id}
                    {c.id === o.default ? " ·" : ""}
                  </button>
                ))}
              </div>
            </div>
            {ch.id === o.default && <p className="ed-hint">This is the default pick, so it normally stays as the main code. You can still change it.</p>}

            <div className="ed-split">
              <CodeEditor
                key={lang + o.id + ch.id}
                value={text}
                onChange={setPatch}
                tab={tabSize(lang)}
                rows={22}
                marks={marks}
                label={lang + " with “" + (ch.label || ch.id) + "”"}
              />
              <div className="ed-diff">
                <span className="ed-label mono">
                  Difference <b className="plus">+{s.add}</b> <b className="minus">−{s.del}</b>
                </span>
                <div className="ed-diffbox mono" data-empty={!hunks.length}>
                  {hunks.length ? (
                    diffRows(base, text)
                      .map((r, i) => ({ ...r, i }))
                      .filter((r, _, all) => r.t !== " " || all.some((x) => x.t !== " " && Math.abs(x.i - r.i) <= 2))
                      .map((r) => (
                        <div key={r.i} className={"df df-" + (r.t === "+" ? "add" : r.t === "-" ? "del" : "same")}>
                          <i>{r.t}</i>
                          <span>{r.s || " "}</span>
                        </div>
                      ))
                  ) : (
                    <p>No change. The code stays as written.</p>
                  )}
                </div>
                <button className="btn btn-line" disabled={!hunks.length} onClick={() => setPatch(base)}>
                  Reset to the main code
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- preview

function Preview({ d }) {
  const b = useMemo(() => normalize(d), [d]);
  if (!b.languages.length) return <div className="ed-empty"><h3>Nothing to preview.</h3><p>Add some code first.</p></div>;
  return (
    <div className="ed-pane ed-preview">
      <p className="ed-hint">
        This is the real block page, exactly what a visitor sees, built from what you have typed so far. Try the options out.
      </p>
      <div className="ed-visitor">
        <BlockPage key={b.id + ":" + b.languages.join()} draft={b} />
      </div>
      <div className="ed-cardprev">
        <span className="ed-sub mono">The card on the browse page</span>
        <div className="ed-cardwrap">
          <BlockCard block={b} index={0} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- history

function History({ d, set, isNew }) {
  const list = d.history || [];
  const [open, setOpen] = useState(null); // version being compared
  const [pin, setPin] = useState(null); // compare two old versions: pinned base
  if (isNew || !list.length)
    return (
      <div className="ed-empty">
        <h3>No history yet.</h3>
        <p>Every save becomes a version you can come back to. Add a note when you save so future you knows why.</p>
      </div>
    );
  const current = strip(d);
  const restore = (h) => {
    set((x) => ({ ...clone(h.snapshot), history: x.history, version: x.version }));
    toast("Loaded v" + h.version, { sub: "Save to keep it as a new version", icon: "↺" });
    setOpen(null);
  };
  const pinned = pin && list.find((h) => h.version + h.at === pin);
  return (
    <div className="ed-pane">
      <p className="ed-hint">
        Newest on top. <b>Compare</b> shows what changed since that version; pin one and compare another to diff two old versions. Restoring loads it into the editor; nothing is live until you save.
      </p>
      {pinned && (
        <p className="ed-pin mono">
          Comparing against v{pinned.version} · <button onClick={() => setPin(null)}>unpin</button>
        </p>
      )}
      <ol className="ed-hist ed-timeline">
        {list.map((h, i) => {
          const k = h.version + h.at;
          const prev = list[i + 1];
          return (
            <li key={k} className={(i === 0 ? "now" : "") + (open === k ? " open" : "")}>
              <span className="ed-dot" aria-hidden="true" />
              <div>
                <b className="mono">v{h.version}</b>
                <span className="mono">
                  {when(h.at)}
                  {h.by && " · " + h.by}
                </span>
                {i === 0 && <em className="tag tag-ink">Current</em>}
                {pin === k && <em className="tag">Pinned</em>}
                <p>{h.note || "No note."}</p>
                <small className="mono">
                  {h.snapshot.languages.join(" · ")} · {h.snapshot.options.length} options
                  {prev && " · " + changeCount(prev.snapshot, h.snapshot) + " vs v" + prev.version}
                </small>
              </div>
              <span className="ad-row-acts">
                <button className="btn btn-line" onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k}>
                  {open === k ? "Hide" : "Compare"}
                </button>
                {i > 0 && (
                  <button className="btn btn-line" onClick={() => setPin(pin === k ? null : k)} title="Use as the base for comparisons">
                    {pin === k ? "Unpin" : "Pin"}
                  </button>
                )}
                <button className="btn btn-line" disabled={i === 0} onClick={() => restore(h)}>
                  Restore
                </button>
              </span>
              {open === k && (
                <div className="ed-hist-diff">
                  <p className="mono">
                    {pinned && pinned !== h ? "v" + pinned.version + " → v" + h.version : i === 0 && prev ? "v" + prev.version + " → v" + h.version : "v" + h.version + " → what is in the editor now"}
                  </p>
                  <Changes key={k + pin} live={pinned && pinned !== h ? pinned.snapshot : i === 0 && prev ? prev.snapshot : h.snapshot} next={pinned && pinned !== h ? h.snapshot : i === 0 && prev ? h.snapshot : current} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// "3 changes": fields + languages whose code differs
function changeCount(a, b) {
  let n = ["title", "category", "note", "about", "deps"].filter((k) => String(a[k] ?? "") !== String(b[k] ?? "")).length;
  const langs = new Set([...(a.languages || []), ...(b.languages || [])]);
  langs.forEach((l) => (a.variants?.[l]?.code ?? "") !== (b.variants?.[l]?.code ?? "") && n++);
  if ((a.options || []).length !== (b.options || []).length) n++;
  return n ? n + " change" + (n === 1 ? "" : "s") : "no changes";
}

// ---------------------------------------------------------------- presets

function PresetsTab({ d, set }) {
  const presets = d.presets || [];
  const [sel, setSel] = useState(presets[0]?.id || null);
  const p = presets.find((x) => x.id === sel) || presets[0] || null;
  const setAll = (fn) => set((x) => ({ ...x, presets: fn(x.presets || []) }));
  const update = (patch) => setAll((list) => list.map((v) => (v.id === p.id ? { ...v, ...patch } : v)));

  const add = () => {
    let n = presets.length + 1;
    while (presets.some((x) => x.id === "preset-" + n)) n++;
    const np = { id: "preset-" + n, label: "Preset " + n, values: {} };
    setAll((list) => [...list, np]);
    setSel(np.id);
  };
  const remove = () => {
    if (!window.confirm("Delete the preset “" + p.label + "”?")) return;
    setAll((list) => list.filter((v) => v.id !== p.id));
    setSel(null);
  };
  const move = (dir) =>
    setAll((list) => {
      const i = list.findIndex((v) => v.id === p.id);
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const dup = () => {
    let n = 2;
    while (presets.some((x) => x.id === p.id + "-" + n)) n++;
    const np = { ...p, id: p.id + "-" + n, label: p.label + " (copy)", values: { ...p.values } };
    setAll((list) => [...list, np]);
    setSel(np.id);
  };
  const pick = (oid, cid) => update({ values: { ...p.values, [oid]: cid } });
  const changes = (x) => d.options.filter((o) => x.values && x.values[o.id] && x.values[o.id] !== o.default).length;

  if (!d.options.length)
    return (
      <div className="ed-empty">
        <h3>Presets need options.</h3>
        <p>A preset is a saved set of picks. Add a toggle or a choice in the Options tab first.</p>
      </div>
    );

  return (
    <div className="ed-pane ed-opts">
      <aside className="ed-optlist">
        <p className="ed-sub mono">Presets · {presets.length}</p>
        <ul>
          {presets.map((x) => (
            <li key={x.id}>
              <button className={p && x.id === p.id ? "on" : ""} onClick={() => setSel(x.id)}>
                <b>{x.label || x.id}</b>
                <small className="mono">{changes(x)} of {d.options.length} changed</small>
              </button>
            </li>
          ))}
        </ul>
        <button className="btn btn-line ed-add" onClick={add}>
          Add a preset +
        </button>
        {!presets.length && <p className="ed-hint">Presets show up above the options as one-click starting points, like “Production” or “Quiet and simple”.</p>}
      </aside>

      {!p ? (
        <div className="ed-empty">
          <h3>No presets yet.</h3>
          <p>Add one on the left, then choose what each option should be set to.</p>
        </div>
      ) : (
        <div className="ed-optedit">
          <div className="ed-optbar">
            <Field label="Name" hint="What visitors click.">
              <input
                value={p.label}
                onChange={(e) => {
                  const label = e.target.value;
                  const auto = p.id === slug(p.label) || /^preset-\d+$/.test(p.id);
                  const id = slug(label);
                  if (auto && id && !presets.some((x) => x.id === id && x !== p)) {
                    update({ label, id });
                    setSel(id);
                  } else update({ label });
                }}
              />
            </Field>
            <Field label="Id" hint="Used in links.">
              <input
                value={p.id}
                onChange={(e) => {
                  const id = slug(e.target.value);
                  update({ id });
                  setSel(id);
                }}
              />
            </Field>
            <span className="ed-optbtns">
              <button className="ad-ic" onClick={() => move(-1)} aria-label="Move up" title="Move up">
                ↑
              </button>
              <button className="ad-ic" onClick={() => move(1)} aria-label="Move down" title="Move down">
                ↓
              </button>
              <button className="ad-ic" onClick={dup} aria-label="Duplicate preset" title="Duplicate">
                ⧉
              </button>
              <button className="ad-ic danger" onClick={remove} aria-label="Delete preset" title="Delete">
                ×
              </button>
            </span>
          </div>

          <div className="ed-choices">
            <span className="ed-sub mono">What it sets · anything left alone stays at the default</span>
            {d.options.map((o) => {
              const cur = (p.values && p.values[o.id]) || o.default;
              return (
                <div className="pr-row" key={o.id}>
                  <div>
                    <b>{o.label}</b>
                    <small className="mono">{o.type === "toggle" ? "toggle" : "choice"}</small>
                  </div>
                  <div className="cz-seg" role="radiogroup" aria-label={o.label}>
                    {o.choices.map((c) => (
                      <button key={c.id} role="radio" aria-checked={cur === c.id} className={cur === c.id ? "on" : ""} onClick={() => pick(o.id, c.id)}>
                        {c.label || c.id}
                        {c.id === o.default ? " ·" : ""}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="ed-hint">
            {changes(p) ? changes(p) + " option" + (changes(p) === 1 ? " differs" : "s differ") + " from the defaults. Check the Preview tab to see it in use." : "Nothing differs from the defaults yet. Pick something."}
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- the editor

export default function Editor({ id }) {
  const all = useAllBlocks();
  const isNew = !id;
  const me = useMe();
  const review = mustReview(me);
  const stored = id ? rawBlock(id) : null;
  // your own change that is waiting for review is what you keep working on
  const mine = stored && stored.pending && stored.pending.by === me?.username;
  const raw = stored ? (mine ? { ...stored.pending.snapshot, pending: undefined } : stored) : null;
  const pending = stored && stored.pending;

  const [base] = useState(() => (raw ? { ...emptyBlock(), version: "1.0.0", ...clone(raw) } : emptyBlock()));
  const [d, setD] = useState(() => base);
  const [tab, setTab] = useState("details");
  const [lang, setLang] = useState(() => base.languages[0]);
  const [lockSlug, setLockSlug] = useState(!isNew);
  const [saved, setSaved] = useState(JSON.stringify(base));
  const [note, setNote] = useState("");

  const dirty = JSON.stringify(d) !== saved;
  const check = useMemo(() => validate(d, all.filter((b) => b.id !== (raw ? raw.id : null)).map((b) => b.id)), [d, all, raw]);

  // leaving with unsaved work
  useEffect(() => {
    if (!dirty) return;
    const on = (e) => (e.preventDefault(), (e.returnValue = ""));
    window.addEventListener("beforeunload", on);
    return () => window.removeEventListener("beforeunload", on);
  }, [dirty]);

  // ⌘S / Ctrl+S saves without leaving the keyboard
  const saveRef = useRef(null);
  useEffect(() => {
    const on = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current?.();
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  // new blocks pick up a filename as soon as there is a slug
  useEffect(() => {
    if (!isNew) return;
    setD((x) => {
      const v = x.variants[x.languages[0]];
      if (!v) return x;
      const auto = !v.filename || v.filename === defaultFile(x.languages[0], "") || /^[\w-]*\.\w+$/.test(v.filename);
      return auto && x.id ? { ...x, variants: { ...x.variants, [x.languages[0]]: { ...v, filename: defaultFile(x.languages[0], x.id) } } } : x;
    });
  }, [d.id, isNew]);

  if (!isNew && !raw) return <NotFound what="block" />;

  const language = d.languages.includes(lang) ? lang : d.languages[0];

  const save = (publish) => {
    if (check.errors.length) {
      const first = check.errors[0];
      setTab(first.where);
      toast("Not saved yet", { sub: first.msg, icon: "!" });
      return false;
    }
    const now = new Date().toISOString();
    const entry = {
      ...d,
      published: publish == null ? d.published : publish,
      updated: now.slice(0, 10),
      version: isNew || !dirty ? d.version : nextVersion(d.version),
    };
    // keep the last 15 saves; a seeded block gets its "original" first
    let history = d.history || [];
    if (!isNew && !history.length) history = [{ version: base.version, at: base.updated + "T00:00:00Z", note: "Original", snapshot: strip(base) }];
    if (isNew || dirty) history = [{ version: entry.version, at: now, note: note.trim() || (isNew ? "First version" : ""), by: me?.username, snapshot: strip(entry) }, ...history].slice(0, 15);
    entry.history = history;
    const res = actions.saveBlock(entry, note.trim());
    setD(entry);
    setSaved(JSON.stringify(entry));
    setNote("");
    if (res && res.queued) toast("Sent for review", { sub: "An admin will look at " + entry.title + " · v" + entry.version, icon: "⧗" });
    else toast(isNew ? "Block created" : "Saved", { sub: entry.title + " · v" + entry.version });
    if (isNew) go(ADMIN + "/edit/" + entry.id);
    return true;
  };

  // a new block is saved as a draft; publishing stays a deliberate click
  saveRef.current = () => save(isNew ? false : null);

  const leave = () => {
    if (dirty && !window.confirm("Leave without saving your changes?")) return;
    go(ADMIN);
  };

  const counts = {
    details: check.errors.filter((e) => e.where === "details").length,
    code: check.errors.filter((e) => e.where === "code").length,
    options: check.errors.filter((e) => e.where === "options").length,
    presets: check.errors.filter((e) => e.where === "presets").length,
  };
  const warnCounts = (w) => check.warnings.filter((x) => x.where === w).length;

  return (
    <Page className="admin ed" cta={false}>
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link> / <Link to={ADMIN}>Admin</Link> / <b>{isNew ? "New block" : d.title || id}</b>
      </nav>

      <header className="ed-head">
        <div>
          <p className="eyebrow">
            {isNew ? "New block" : "Editing · v" + d.version} · {d.published ? "Live" : "Draft"}
          </p>
          <h1>{d.title.trim() || (isNew ? "Untitled block" : id)}</h1>
        </div>
        <div className="ed-acts">
          {dirty && (
            <span className="ed-dirty mono">
              ● Unsaved <kbd>{/Mac|iP/.test(navigator.platform) ? "⌘" : "Ctrl "}S</kbd>
            </span>
          )}
          <button className="btn btn-line" onClick={leave}>
            {dirty ? "Discard" : "Back"}
          </button>
          {!isNew && (
            <Link className="btn btn-line" to={"/blocks/" + d.id}>
              View ↗
            </Link>
          )}
          {d.published ? (
            <>
              <button className="btn btn-line" onClick={() => save(false)}>
                Unpublish
              </button>
              <button className="btn btn-ink" onClick={() => save(true)} disabled={!dirty}>
                {review ? "Submit for review" : "Save changes"}
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-line" onClick={() => save(false)} disabled={!dirty && !isNew}>
                Save draft
              </button>
              <button className="btn btn-ink" onClick={() => save(true)}>
                {review ? "Request publish" : "Publish"}
              </button>
            </>
          )}
        </div>
      </header>

      {pending && (
        <div className={"ed-review mac s-" + pending.status} role="status">
          <b>{pending.status === "changes" ? "Changes requested" : "Waiting for review"}</b>
          <span>
            {pending.status === "changes"
              ? (pending.reviewer || "An admin") + ": “" + (pending.feedback || "Have another look.") + "” Edit and submit again."
              : (mine ? "Your " : pending.by + "'s ") + pending.kind + " request from " + when(pending.at) + (mine ? ". You are editing that version; the live one is unchanged." : ". The live block below is unchanged.")}
          </span>
          <Link className="btn btn-line" to={ADMIN + "/review"}>
            Open the review queue
          </Link>
        </div>
      )}

      <div className="ed-tabs" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {l}
            {counts[k] > 0 && <b className="ed-badge err">{counts[k]}</b>}
            {!counts[k] && warnCounts(k) > 0 && <b className="ed-badge">{warnCounts(k)}</b>}
          </button>
        ))}
      </div>

      <div className={"ed-wrap" + (tab === "preview" ? " wide" : "")}>
        <div className="ed-main card mac">
          {tab === "details" && <Details d={d} set={setD} isNew={isNew} lockSlug={lockSlug} setLockSlug={setLockSlug} all={all} />}
          {tab === "code" && <CodeTab d={d} set={setD} lang={language} setLang={setLang} />}
          {tab === "options" && <OptionsTab d={d} set={setD} lang={language} setLang={setLang} />}
          {tab === "presets" && <PresetsTab d={d} set={setD} />}
          {tab === "preview" && <Preview d={d} />}
          {tab === "history" && <History d={d} set={setD} isNew={isNew} />}
        </div>

        <aside className="ed-checks card mac" aria-label="Checks">
          <p className="eyebrow">Checks</p>
          {!check.errors.length && !check.warnings.length ? (
            <p className="ed-ok">All good. Ready to ship.</p>
          ) : (
            <ul>
              {check.errors.map((e, i) => (
                <li key={"e" + i} className="err">
                  <button onClick={() => setTab(e.where)}>
                    <i aria-hidden="true">✕</i>
                    {e.msg}
                  </button>
                </li>
              ))}
              {check.warnings.map((e, i) => (
                <li key={"w" + i} className="warn">
                  <button onClick={() => setTab(e.where)}>
                    <i aria-hidden="true">!</i>
                    {e.msg}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className="ed-note-field">
            <span className="mono">Change note</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed? (optional)" maxLength={90} />
          </label>
          <p className="ed-keys mono">Errors stop saving. Warnings are only advice.</p>
        </aside>
      </div>
    </Page>
  );
}

export { LANGUAGES };
