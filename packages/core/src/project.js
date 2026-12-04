// Looking at a project to decide where blocks go and which language to pick.
// `fs` is a tiny interface so the same code runs in Node, in VS Code
// (workspace.fs) and in tests: { exists(path), read(path) } both async.

export const LANG_FILES = [
  ["TypeScript", ["tsconfig.json", "package.json", "deno.json", "bun.lockb"]],
  ["Go", ["go.mod"]],
  ["Python", ["pyproject.toml", "requirements.txt", "setup.py", "Pipfile", "setup.cfg"]],
  ["Rust", ["Cargo.toml"]],
  ["Java", ["pom.xml", "build.gradle"]],
  ["Kotlin", ["build.gradle.kts"]],
  ["Ruby", ["Gemfile"]],
  ["PHP", ["composer.json"]],
  ["C#", ["global.json", "Directory.Build.props"]],
  ["Swift", ["Package.swift"]],
];

export const join = (...p) =>
  p
    .filter((x) => x !== "" && x != null)
    .join("/")
    .replace(/\/+/g, "/")
    .replace(/\/\.\//g, "/");

// { languages: ["TypeScript", ...], lang, dir, goModule, srcDir }
export async function detectProject(fs, root = ".", config = {}) {
  const found = [];
  for (const [lang, marks] of LANG_FILES) {
    for (const f of marks) {
      if (await fs.exists(join(root, f))) {
        found.push(lang);
        break;
      }
    }
  }
  let goModule = "";
  if (found.includes("Go")) {
    const mod = await fs.read(join(root, "go.mod")).catch(() => "");
    goModule = (mod.match(/^module\s+(\S+)/m) || [])[1] || "";
  }
  const hasSrc = await fs.exists(join(root, "src"));
  const lang = config.language || found[0] || "TypeScript";
  // where blocks live: config wins, then the language's habit
  const dir =
    config.dir ||
    (lang === "TypeScript" ? (hasSrc ? "src/blocks" : "blocks") : lang === "Go" ? "internal/blocks" : lang === "Python" ? (hasSrc ? "src/blocks" : "blocks") : "blocks");
  return { languages: found, lang, dir, goModule, hasSrc };
}

// blocks.json at the project root (optional): { "language": "Go", "dir": "pkg/blocks", "registry": "https://..." }
export async function readConfig(fs, root = ".") {
  try {
    const raw = await fs.read(join(root, "infra-blocks.json"));
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
