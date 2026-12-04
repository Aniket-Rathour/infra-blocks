// The Library panel: search, pick options, watch the code change, add in one click.
// Plain DOM, no framework; state lives in `S` and render() redraws.
(function () {
  const vscode = acquireVsCodeApi();
  const saved = vscode.getState() || {};
  const S = {
    blocks: [],
    installed: {},
    project: null,
    q: saved.q || "",
    cat: saved.cat || "",
    open: saved.open || null, // block id in detail view
    lang: null,
    values: {},
    preview: null,
    busy: false,
    error: "",
  };
  const app = document.getElementById("app");
  const send = (m) => vscode.postMessage(m);
  const keep = () => vscode.setState({ q: S.q, cat: S.cat, open: S.open });
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const SHORT = { TypeScript: "TS", Go: "Go", Python: "Py" };

  function el(html) {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content;
  }

  function matches(b) {
    if (S.cat && b.category !== S.cat) return false;
    const words = S.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = (b.id + " " + b.title + " " + b.note + " " + (b.tags || []).join(" ") + " " + b.category + " " + Object.values(b.exports || {}).flat().join(" ")).toLowerCase();
    return words.every((w) => hay.includes(w));
  }

  function list() {
    const cats = [...new Set(S.blocks.map((b) => b.category))];
    const shown = S.blocks.filter(matches);
    const n = Object.keys(S.installed).length;
    app.innerHTML = "";
    app.append(
      el(`
      <div class="top">
        <input id="q" type="search" placeholder="Search ${S.blocks.length} blocks… (retry, csrf, jwt)" value="${esc(S.q)}" aria-label="Search blocks">
        <div class="chips" role="group" aria-label="Category">
          <button class="chip ${S.cat ? "" : "on"}" data-cat="">All</button>
          ${cats.map((c) => `<button class="chip ${S.cat === c ? "on" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("")}
        </div>
        ${S.project ? `<p class="muted small">${esc(S.project.lang)} project · ${n} installed · into <code>${esc(S.project.dir)}</code></p>` : `<p class="muted small">Open a folder to add blocks.</p>`}
      </div>
      <ul class="cards">
        ${shown
          .map((b) => {
            const inst = S.installed[b.id];
            const ex = (b.exports && (b.exports[S.project && S.project.lang] || Object.values(b.exports)[0])) || [];
            return `<li><button class="card" data-open="${esc(b.id)}">
              <span class="row"><b>${esc(b.title)}</b>${inst ? `<i class="badge ok">✓ v${esc(inst.version)}</i>` : ""}</span>
              <span class="muted">${esc(b.note)}</span>
              <span class="row meta">${b.languages.map((l) => `<i class="lang">${SHORT[l] || esc(l)}</i>`).join("")}<code>${ex.map(esc).join(", ")}</code></span>
            </button>${inst ? "" : `<button class="quick" data-add="${esc(b.id)}" title="Add with defaults" aria-label="Add ${esc(b.id)}">＋</button>`}</li>`;
          })
          .join("")}
      </ul>
      ${shown.length ? "" : `<p class="muted pad">Nothing matches “${esc(S.q)}”.</p>`}
    `),
    );
    const q = app.querySelector("#q");
    q.addEventListener("input", (e) => {
      S.q = e.target.value;
      keep();
      const pos = q.selectionStart;
      list();
      const nq = app.querySelector("#q");
      nq.focus();
      nq.setSelectionRange(pos, pos);
    });
    app.querySelectorAll("[data-cat]").forEach((b) => b.addEventListener("click", () => ((S.cat = b.dataset.cat), keep(), list())));
    app.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openBlock(b.dataset.open)));
    app.querySelectorAll("[data-add]").forEach((b) =>
      b.addEventListener("click", () => {
        b.disabled = true;
        b.textContent = "…";
        send({ type: "add", id: b.dataset.add });
      }),
    );
  }

  function openBlock(id) {
    const b = S.blocks.find((x) => x.id === id);
    if (!b) return;
    S.open = id;
    const inst = S.installed[id];
    S.lang = (inst && inst.lang) || (S.project && b.languages.includes(S.project.lang) ? S.project.lang : b.languages[0]);
    S.values = Object.fromEntries(b.options.map((o) => [o.id, o.default]));
    S.preview = null;
    keep();
    detail();
    ask();
  }

  const ask = () => send({ type: "preview", id: S.open, lang: S.lang, values: S.values });

  function detail() {
    const b = S.blocks.find((x) => x.id === S.open);
    if (!b) return ((S.open = null), list());
    const p = S.preview && S.preview.id === b.id ? S.preview : null;
    const inst = S.installed[b.id];
    const changed = b.options.filter((o) => S.values[o.id] !== o.default).length;
    app.innerHTML = "";
    app.append(
      el(`
      <div class="detail">
        <button class="back" id="back">← All blocks</button>
        <h2>${esc(b.title)}</h2>
        <p class="muted small">${esc(b.id)}@${esc(b.version)} · ${esc(b.category)} · ${esc(b.license)}${inst ? ` · <span class="ok">installed v${esc(inst.version)}</span>` : ""}</p>
        <p>${esc(p ? p.about : b.note)}</p>

        <div class="seg" role="tablist" aria-label="Language">
          ${b.languages.map((l) => `<button role="tab" aria-selected="${l === S.lang}" class="${l === S.lang ? "on" : ""}" data-lang="${esc(l)}">${esc(l)}</button>`).join("")}
        </div>

        ${
          b.presets.length
            ? `<div class="group"><span class="label">Presets</span><div class="chips">${b.presets
                .map((pr) => {
                  const on = Object.entries(pr.values).every(([k, v]) => S.values[k] === v);
                  return `<button class="chip ${on ? "on" : ""}" data-preset="${esc(pr.id)}">${esc(pr.label)}</button>`;
                })
                .join("")}${changed ? `<button class="chip ghost" id="reset">Reset</button>` : ""}</div></div>`
            : ""
        }

        ${b.options
          .map(
            (o) => `<div class="opt">
              <div><b>${esc(o.label)}</b><span class="muted small">${esc(o.help)}</span></div>
              ${
                o.type === "toggle"
                  ? `<button class="switch ${S.values[o.id] === "on" ? "on" : ""}" role="switch" aria-checked="${S.values[o.id] === "on"}" data-toggle="${esc(o.id)}" aria-label="${esc(o.label)}"><i></i></button>`
                  : `<div class="seg small">${o.choices.map((c) => `<button class="${S.values[o.id] === c.id ? "on" : ""}" data-opt="${esc(o.id)}" data-val="${esc(c.id)}">${esc(c.label)}</button>`).join("")}</div>`
              }
            </div>`,
          )
          .join("")}

        <div class="actions">
          <button class="primary" id="add" ${S.busy || !S.project ? "disabled" : ""}>${S.busy ? "Adding…" : inst ? "Reinstall with these options" : "Add to project"}</button>
          ${inst ? `<button id="openf">Open files</button>` : ""}
          <button id="web" title="Open on the website">↗</button>
        </div>
        ${!S.project ? `<p class="muted small">Open a folder to add blocks.</p>` : ""}

        ${
          p
            ? `<div class="group"><span class="label">Then in your code</span>
               <div class="import"><code>${esc(p.importLine)}</code><button id="copyImp" title="Copy">⧉</button></div></div>
               ${p.problems.length ? `<p class="warn small">${p.problems.map(esc).join("<br>")}</p>` : ""}
               <div class="group"><span class="label">${esc(p.file)}${changed ? ` · ${changed} option${changed > 1 ? "s" : ""} on` : ""}</span>
               <pre class="code"><code>${esc(p.code)}</code></pre>
               <button class="ghostbtn" id="copyCode">Copy code</button></div>
               <div class="group"><span class="label">Files it adds · ${p.files.length}</span><ul class="files">${p.files.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>
               ${p.notes.length ? `<div class="group"><span class="label">Good to know</span><ul class="notes">${p.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>` : ""}`
            : `<p class="muted pad">Building the preview…</p>`
        }
        ${S.error ? `<p class="warn">${esc(S.error)}</p>` : ""}
      </div>
    `),
    );
    const on = (id, fn) => {
      const x = app.querySelector("#" + id);
      if (x) x.addEventListener("click", fn);
    };
    on("back", () => ((S.open = null), keep(), list()));
    on("add", () => {
      S.busy = true;
      detail();
      send({ type: "add", id: b.id, lang: S.lang, values: S.values });
    });
    on("openf", () => send({ type: "open", id: b.id }));
    on("web", () => send({ type: "website", id: b.id }));
    on("reset", () => ((S.values = Object.fromEntries(b.options.map((o) => [o.id, o.default]))), detail(), ask()));
    on("copyImp", () => send({ type: "copy", text: p.importLine }));
    on("copyCode", () => send({ type: "copy", text: p.code }));
    app.querySelectorAll("[data-lang]").forEach((x) => x.addEventListener("click", () => ((S.lang = x.dataset.lang), detail(), ask())));
    app.querySelectorAll("[data-toggle]").forEach((x) =>
      x.addEventListener("click", () => {
        S.values[x.dataset.toggle] = S.values[x.dataset.toggle] === "on" ? "off" : "on";
        detail();
        ask();
      }),
    );
    app.querySelectorAll("[data-opt]").forEach((x) => x.addEventListener("click", () => ((S.values[x.dataset.opt] = x.dataset.val), detail(), ask())));
    app.querySelectorAll("[data-preset]").forEach((x) =>
      x.addEventListener("click", () => {
        const pr = b.presets.find((y) => y.id === x.dataset.preset);
        S.values = { ...Object.fromEntries(b.options.map((o) => [o.id, o.default])), ...pr.values };
        detail();
        ask();
      }),
    );
  }

  window.addEventListener("message", (e) => {
    const m = e.data;
    if (m.type === "index") {
      S.blocks = m.blocks;
      S.installed = m.installed;
      S.project = m.project;
      S.busy = false;
      if (S.open && S.blocks.some((b) => b.id === S.open)) {
        if (!S.lang) return openBlock(S.open);
        detail();
      } else list();
    }
    if (m.type === "preview" && m.id === S.open) {
      S.preview = m;
      S.error = "";
      detail();
    }
    if (m.type === "added") S.busy = false;
    if (m.type === "error") {
      S.busy = false;
      S.error = m.message;
      if (S.open) detail();
      else app.innerHTML = `<p class="warn pad">${esc(m.message)}</p><p class="pad"><button id="retry">Try again</button></p>`;
      const r = document.getElementById("retry");
      if (r) r.addEventListener("click", () => send({ type: "refresh" }));
    }
  });
  send({ type: "ready" });
})();
