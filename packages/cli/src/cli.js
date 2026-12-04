import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { add, doctor, fixBarrels, openWorkspace, planBlock, remove, status, update, DEFAULT_REGISTRY } from "@infra-blocks/core";
import { nodeFs, openNodeRegistry } from "@infra-blocks/core/node";

const VERSION = "0.1.0";

// ---- tiny terminal kit ----
const tty = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (c) => (s) => (tty ? "\x1b[" + c + "m" + s + "\x1b[0m" : String(s));
const c = { dim: paint(2), bold: paint(1), green: paint(32), yellow: paint(33), red: paint(31), cyan: paint(36), gold: paint("38;5;178") };
const out = (...a) => console.log(...a);

// flags: --x, --x=1, --x 1, -f; repeated --set collects
export function parse(argv) {
  const args = [];
  const flags = { set: [] };
  const short = { f: "force", y: "yes", h: "help", v: "version", l: "lang", p: "preset", d: "dir", j: "json" };
  const bool = new Set(["force", "yes", "help", "version", "json", "dry-run", "no-tests", "fix", "all"]);
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    if (a === "--") {
      args.push(...argv.slice(i + 1));
      break;
    }
    if (/^-[a-z]$/.test(a)) a = "--" + short[a[1]];
    if (a.startsWith("--")) {
      let [k, v] = a.slice(2).split(/=(.*)/s);
      if (v === undefined && !bool.has(k) && argv[i + 1] && !argv[i + 1].startsWith("-")) v = argv[++i];
      if (k === "set") flags.set.push(v);
      else flags[k] = v === undefined ? true : v;
    } else args.push(a);
  }
  return { args, flags };
}

const LANGS = { ts: "TypeScript", typescript: "TypeScript", js: "TypeScript", go: "Go", golang: "Go", py: "Python", python: "Python" };
const langOf = (s) => (s ? LANGS[String(s).toLowerCase()] || s : undefined);

// --set jitter=on --set strategy=linear  /  retry-backoff:jitter=on for multi-block adds
function valuesFrom(sets, ids) {
  const flat = {};
  const per = {};
  for (const s of sets) {
    const m = String(s).match(/^(?:([\w-]+):)?([\w-]+)=(.+)$/);
    if (!m) throw new Error('Use --set option=value (got "' + s + '").');
    const [, id, k, v] = m;
    if (id) (per[id] ||= {})[k] = v;
    else flat[k] = v;
  }
  if (ids.length === 1) return { ...flat, ...(per[ids[0]] || {}) };
  if (Object.keys(flat).length) throw new Error("With several blocks, say which one: --set retry-backoff:jitter=on");
  return per;
}

const HELP = `
${c.gold("infra-blocks")} ${c.dim("v" + VERSION)}  production-ready code blocks, dropped into your project

${c.bold("Usage")}
  infra-blocks <command> [options]

${c.bold("Find")}
  search [words]          find blocks          ${c.dim("--category Auth --lang go --tag http")}
  list                    every block
  stacks                  bundles of blocks    ${c.dim("add stack:auth-starter")}
  info <id>               options, presets, languages, exports

${c.bold("Use")}
  add <id...>             add blocks           ${c.dim("--preset production --set jitter=on --lang go")}
  remove <id...>          take blocks out      ${c.dim("--force to drop edited files")}
  update [id...]          pull newer versions  ${c.dim("your edits are kept; new code lands in .incoming")}
  status                  what is installed and what changed
  doctor                  health check with fixes ${c.dim("--fix rewrites the barrel")}
  init                    write infra-blocks.json ${c.dim("--lang --dir --registry")}

${c.bold("Everywhere")}
  --json                  machine-readable output (for scripts and AI agents)
  --dry-run               show what would change, write nothing
  --dir <path>            where blocks live     ${c.dim("default: src/blocks, blocks, internal/blocks")}
  --registry <url|path>   another registry      ${c.dim("or INFRA_BLOCKS_REGISTRY")}
  --cwd <path>            run against another folder

${c.bold("Then in your code")}
  import { retry, csrf } from "./blocks";
`;

export async function main(argv) {
  const { args, flags } = parse(argv);
  const [cmd, ...rest] = args;
  if (flags.version) return out(VERSION), 0;
  if (!cmd || flags.help || cmd === "help") return out(HELP), 0;

  const cwd = flags.cwd || process.cwd();
  const json = !!flags.json;
  const emit = (data, human) => (json ? out(JSON.stringify(data, null, 2)) : human());
  const reg = () => openNodeRegistry(flags.registry);
  const ws = () => openWorkspace(nodeFs, cwd, { ...(flags.dir ? { dir: flags.dir } : {}), ...(flags.lang && cmd === "init" ? { language: langOf(flags.lang) } : {}) });

  switch (cmd) {
    case "search":
    case "find":
    case "list":
    case "ls": {
      const r = await reg();
      const list = r.search(rest.join(" "), { category: flags.category, language: langOf(flags.lang), tag: flags.tag });
      return (
        emit(list, () => {
          if (!list.length) return out(c.dim("Nothing matches. Try fewer words, or `infra-blocks list`."));
          const w = Math.max(...list.map((b) => b.id.length));
          list.forEach((b) =>
            out("  " + c.bold(b.id.padEnd(w)) + "  " + c.dim(b.category.padEnd(13)) + b.languages.map((l) => ({ TypeScript: "ts", Go: "go", Python: "py" })[l] || l).join(" ").padEnd(10) + " " + c.dim(b.note.slice(0, 70))),
          );
          out(c.dim("\n  " + list.length + " block" + (list.length === 1 ? "" : "s") + " · infra-blocks info <id> · infra-blocks add <id>"));
        }),
        0
      );
    }

    case "stacks": {
      const r = await reg();
      const st = r.stacks();
      return (
        emit(st, () => {
          st.forEach((s) => out("  " + c.bold(("stack:" + s.id).padEnd(26)) + c.dim(s.tagline) + "\n  " + " ".repeat(26) + c.cyan(s.blocks.join(" + "))));
          out(c.dim("\n  infra-blocks add stack:<id>"));
        }),
        0
      );
    }

    case "info":
    case "show": {
      if (!rest[0]) throw new Error("Which block? infra-blocks info retry-backoff");
      const r = await reg();
      const b = await r.get(rest[0]);
      const meta = r.find(b.id);
      return (
        emit(meta, () => {
          out("\n  " + c.gold(c.bold(b.title)) + "  " + c.dim(b.id + "@" + b.version + " · " + b.category + " · " + b.license));
          out("  " + (b.about || b.note) + "\n");
          out("  " + c.bold("Languages") + "  " + b.languages.join(", "));
          for (const [l, names] of Object.entries(meta.exports || {})) out("  " + c.bold("Exports".padEnd(9)) + "  " + c.dim(l.padEnd(11)) + names.join(", "));
          if (b.deps) out("  " + c.bold("Needs".padEnd(9)) + "  " + b.deps);
          if (meta.options.length) {
            out("\n  " + c.bold("Options") + c.dim("  --set id=choice"));
            meta.options.forEach((o) => out("    " + c.cyan(o.id.padEnd(12)) + o.choices.map((ch) => (ch.id === o.default ? c.bold(ch.id) + c.dim("*") : ch.id)).join(" | ") + c.dim("  " + (o.help || o.label))));
          }
          if (meta.presets.length) {
            out("\n  " + c.bold("Presets") + c.dim("  --preset id"));
            meta.presets.forEach((p) => out("    " + c.cyan(p.id.padEnd(12)) + c.dim(Object.entries(p.values).map(([k, v]) => k + "=" + v).join(" "))));
          }
          out("\n  " + c.dim("infra-blocks add " + b.id) + "\n");
        }),
        0
      );
    }

    case "add":
    case "i":
    case "install": {
      if (!rest.length) throw new Error("Which block? infra-blocks add retry-backoff");
      const [r, w] = await Promise.all([reg(), ws()]);
      const lang = langOf(flags.lang);
      // the website's copy button writes --with jitter,strategy=linear: same as --set
      if (flags.with) String(flags.with).split(",").filter(Boolean).forEach((w) => flags.set.push(w.includes("=") ? w : w + "=on"));
      if (flags["dry-run"] && !json) {
        for (const id of rest) {
          const p = planBlock(await r.get(id), { lang, fallbackLang: w.project.lang, preset: flags.preset, values: valuesFrom(flags.set, [id]), dir: w.dir, goModule: w.project.goModule, tests: !flags["no-tests"] });
          out(c.bold(id) + c.dim(" (" + p.lang + ")"));
          p.files.forEach((f) => out("  + " + f.path + c.dim("  " + f.content.split("\n").length + " lines")));
          p.problems.forEach((x) => out("  " + c.yellow("! " + x)));
        }
        return 0;
      }
      const rep = await add(w, r, rest, { lang, preset: flags.preset, values: valuesFrom(flags.set, rest), force: !!flags.force, dryRun: !!flags["dry-run"], tests: !flags["no-tests"] });
      emit(rep, () => {
        rep.added.forEach((a) => {
          out(c.green("✔ ") + c.bold(a.id) + c.dim("@" + a.version + " · " + a.lang + (a.requiredBy ? " · needed by " + a.requiredBy : "")));
          a.files.forEach((f) => out(c.dim("   + " + f)));
        });
        rep.skipped.forEach((s) => out(c.yellow("• ") + c.bold(s.id) + " " + c.dim(s.reason)));
        rep.problems.forEach((p) => out(c.yellow("! ") + p));
        if (rep.added.length) {
          const main = rep.added.filter((a) => !a.requiredBy);
          if (rep.stacks && rep.stacks.length) out("\n  " + c.gold("Stack ") + rep.stacks.join(", ") + c.dim(" · " + rep.added.length + " blocks"));
          out("\n  " + c.bold("Use it:"));
          // one line per language: every new name from the same barrel
          const byLang = {};
          main.forEach((a) => (byLang[a.lang] ||= []).push(a));
          for (const [lang, list] of Object.entries(byLang)) {
            const names = list.flatMap((a) => a.exports);
            if (lang === "TypeScript") out("  " + c.cyan(list[0].importLine.replace(/\{[^}]*\}/, "{ " + names.join(", ") + " }")) + c.dim("  // from the project root"));
            else if (lang === "Python") out("  " + c.cyan(list[0].importLine.replace(/import .*$/, "import " + names.join(", "))));
            else list.forEach((a) => out("  " + c.cyan(a.importLine) + c.dim("  // " + a.exports.map((n) => a.importLine.split("/").pop().replace(/"$/, "") + "." + n).join(", "))));
          }
          out("");
        }
      });
      return rep.added.length || rep.skipped.length ? 0 : 1;
    }

    case "remove":
    case "rm":
    case "uninstall": {
      if (!rest.length) throw new Error("Which block? infra-blocks remove retry-backoff");
      const rep = await remove(await ws(), rest, { force: !!flags.force });
      emit(rep, () => {
        rep.removed.forEach((id) => out(c.green("✔ ") + "removed " + c.bold(id)));
        rep.skipped.forEach((s) => out(c.yellow("• ") + c.bold(s.id) + " " + c.dim(s.reason)));
      });
      return rep.skipped.length && !rep.removed.length ? 1 : 0;
    }

    case "update":
    case "up": {
      const [r, w] = await Promise.all([reg(), ws()]);
      const vals = flags.set.length ? valuesFrom(flags.set, rest.length === 1 ? rest : ["_"]) : undefined;
      const rep = await update(w, r, rest, { force: !!flags.force || !!vals, values: vals, dryRun: !!flags["dry-run"] });
      emit(rep, () => {
        rep.updated.forEach((u) => out(c.green("✔ ") + c.bold(u.id) + c.dim(" " + u.from + " → " + u.to)));
        if (rep.current.length) out(c.dim("  up to date: " + rep.current.join(", ")));
        rep.incoming.forEach((f) => out(c.yellow("• ") + "you edited " + f + c.dim(" → new version in " + f + ".incoming")));
        rep.problems.forEach((p) => out(c.yellow("! ") + p));
      });
      return 0;
    }

    case "status":
    case "st": {
      const w = await ws();
      const r = await reg().catch(() => null);
      const st = await status(w, r);
      return (
        emit({ dir: w.dir, language: w.project.lang, blocks: st }, () => {
          if (!st.length) return out(c.dim("No blocks in " + w.dir + " yet. Try: infra-blocks add retry-backoff"));
          out(c.dim("  " + w.dir + " · " + w.project.lang + "\n"));
          st.forEach((s) =>
            out(
              "  " + c.bold(s.id.padEnd(20)) + c.dim(("v" + s.version).padEnd(9)) + (s.outdated ? c.yellow("→ v" + s.latest + "  ") : "") + (s.changed.length ? c.cyan(s.changed.length + " edited  ") : "") + c.dim(s.exports.join(", ")),
            ),
          );
        }),
        0
      );
    }

    case "doctor":
    case "check": {
      const w = await ws();
      const r = await reg().catch(() => null);
      if (flags.fix) {
        const fixed = await fixBarrels(w);
        if (!json) fixed.forEach((f) => out(c.green("✔ ") + "rewrote " + f));
      }
      const rep = await doctor(w, r);
      emit(rep, () => {
        const icon = { error: c.red("✖"), warn: c.yellow("▲"), info: c.cyan("ℹ") };
        out("\n  " + c.bold("Block doctor") + "  " + (rep.score >= 90 ? c.green : rep.score >= 60 ? c.yellow : c.red)(rep.score + "/100") + (r ? "" : c.dim("  (registry offline: skipped version checks)")) + "\n");
        if (!rep.findings.length) out("  " + c.green("All healthy.") + "\n");
        rep.findings.forEach((f) => out("  " + icon[f.level] + " " + (f.id ? c.bold(f.id) + " " : "") + f.msg + (f.fix ? "\n      " + c.dim("→ " + f.fix) : "")));
        out("");
      });
      return rep.findings.some((f) => f.level === "error") ? 1 : 0;
    }

    case "init": {
      const w = await ws();
      const cfg = { $schema: "https://infra-blocks.dev/schema/config.json", language: langOf(flags.lang) || w.project.lang, dir: flags.dir || w.dir, registry: flags.registry || DEFAULT_REGISTRY };
      if (!flags["dry-run"]) await writeFile(join(cwd, "infra-blocks.json"), JSON.stringify(cfg, null, 2) + "\n");
      emit(cfg, () => out(c.green("✔ ") + "infra-blocks.json · " + cfg.language + " · blocks in " + cfg.dir));
      return 0;
    }

    default:
      throw new Error('Unknown command "' + cmd + '". Run infra-blocks --help.');
  }
}
