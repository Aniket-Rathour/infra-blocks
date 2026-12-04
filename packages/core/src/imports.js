// Blocks on the website are written to be read, so their import lines are left
// out. Installed blocks have to compile, so we add them back: a small,
// conservative goimports / isort for the names blocks actually use.
// Only adds; never removes or reorders what the author wrote.

const GO = {
  context: "context",
  time: "time",
  sync: "sync",
  atomic: "sync/atomic",
  errors: "errors",
  fmt: "fmt",
  strings: "strings",
  strconv: "strconv",
  bytes: "bytes",
  io: "io",
  os: "os",
  log: "log",
  slog: "log/slog",
  math: "math",
  sort: "sort",
  slices: "slices",
  maps: "maps",
  regexp: "regexp",
  unicode: "unicode",
  http: "net/http",
  httptest: "net/http/httptest",
  net: "net",
  netip: "net/netip",
  url: "net/url",
  json: "encoding/json",
  hex: "encoding/hex",
  base64: "encoding/base64",
  hmac: "crypto/hmac",
  sha256: "crypto/sha256",
  sha512: "crypto/sha512",
  subtle: "crypto/subtle",
  ed25519: "crypto/ed25519",
  argon2: "golang.org/x/crypto/argon2",
  bcrypt: "golang.org/x/crypto/bcrypt",
  testing: "testing",
  uuid: "github.com/google/uuid",
};

// crypto/rand vs math/rand: decided by what is called
const goRand = (code) => (/\brand\.(Read|Int\(|Prime|Reader)\b/.test(code) ? "crypto/rand" : /\brand\.\w+/.test(code) ? "math/rand/v2" : "");

function goImports(code) {
  const m = code.match(/^package\s+\w+\s*$/m);
  if (!m) return code;
  const have = new Set();
  const block = code.match(/^import\s*\(([\s\S]*?)\)/m);
  const singles = [...code.matchAll(/^import\s+(?:\w+\s+)?"([^"]+)"/gm)].map((x) => x[1]);
  if (block) [...block[1].matchAll(/"([^"]+)"/g)].forEach((x) => have.add(x[1]));
  singles.forEach((s) => have.add(s));
  const haveNames = new Set([...have].map((p) => p.split("/").pop().replace(/^v\d+$/, "rand")));
  // strip strings and comments before looking for pkg.Name uses
  const body = code
    .replace(/\/\/.*$/gm, "")
    .replace(/`[^`]*`/g, '""')
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
  const locals = new Set([...body.matchAll(/\b(\w+)\s*:?=/g)].map((x) => x[1]).concat([...body.matchAll(/func\s*(?:\([^)]*\)\s*)?\w*\(([^)]*)\)/g)].flatMap((x) => x[1].split(",").map((p) => p.trim().split(/\s+/)[0]))));
  const need = new Set();
  for (const [, sel] of body.matchAll(/\b([a-z][a-z0-9]*)\.[A-Za-z_]/g)) {
    if (haveNames.has(sel) || locals.has(sel)) continue;
    if (sel === "rand") {
      const r = goRand(body);
      if (r && !have.has(r)) need.add(r);
    } else if (GO[sel] && !have.has(GO[sel])) need.add(GO[sel]);
  }
  if (!need.size) return code;
  const std = [...need].filter((p) => !p.includes(".")).sort();
  const ext = [...need].filter((p) => p.includes(".")).sort();
  if (block) {
    // merge into the existing block
    const merged = [...new Set([...block[1].split("\n").map((l) => l.trim()).filter(Boolean), ...std.map((p) => '"' + p + '"'), ...ext.map((p) => '"' + p + '"')])];
    return code.replace(block[0], "import (\n\t" + merged.join("\n\t") + "\n)");
  }
  const lines = std.map((p) => '\t"' + p + '"').concat(ext.length && std.length ? [""] : [], ext.map((p) => '\t"' + p + '"'));
  const imp = "\nimport (\n" + lines.join("\n") + "\n)\n";
  return code.replace(m[0], m[0] + "\n" + imp.replace(/\n$/, ""));
}

const PY = ["pytest", "time", "random", "os", "re", "json", "hmac", "hashlib", "base64", "secrets", "logging", "functools", "threading", "uuid", "ipaddress", "contextvars", "sys", "math", "dataclasses", "typing", "collections", "itertools", "io"];
const PY_FROM = {
  wraps: "functools",
  dataclass: "dataclasses",
  field: "dataclasses",
  Any: "typing",
  Callable: "typing",
  Optional: "typing",
  Iterable: "typing",
  TypeVar: "typing",
  ContextVar: "contextvars",
  ip_address: "ipaddress",
  ip_network: "ipaddress",
  compare_digest: "hmac",
  Lock: "threading",
  deque: "collections",
  OrderedDict: "collections",
  monotonic: "time",
  datetime: "datetime",
  timedelta: "datetime",
  timezone: "datetime",
  urlsafe_b64encode: "base64",
  urlsafe_b64decode: "base64",
  token_bytes: "secrets",
  token_urlsafe: "secrets",
};

function pyImports(code) {
  const body = code.replace(/#.*$/gm, "").replace(/("""|''')[\s\S]*?\1/g, "").replace(/(["'])(?:(?!\1)[^\\\n]|\\.)*\1/g, "''");
  const imported = new Set();
  for (const m of code.matchAll(/^\s*import\s+([\w., ]+)/gm)) m[1].split(",").forEach((x) => imported.add(x.trim().split(/\s+as\s+/).pop()));
  for (const m of code.matchAll(/^\s*from\s+[\w.]+\s+import\s+([\w, ()]+)/gm)) m[1].replace(/[()]/g, "").split(",").forEach((x) => imported.add(x.trim().split(/\s+as\s+/).pop()));
  const defined = new Set([...body.matchAll(/^\s*(?:def|class)\s+(\w+)/gm)].map((x) => x[1]).concat([...body.matchAll(/^\s*(\w+)\s*=/gm)].map((x) => x[1])));
  const mods = PY.filter((m) => !imported.has(m) && !defined.has(m) && new RegExp("\\b" + m + "\\.\\w").test(body));
  const froms = {};
  for (const [name, mod] of Object.entries(PY_FROM)) {
    if (imported.has(name) || defined.has(name)) continue;
    // a bare use, not an attribute (time.monotonic is covered by `import time`)
    if (new RegExp("(^|[^.\\w])" + name + "\\b(?!\\s*=)").test(body)) (froms[mod] ||= []).push(name);
  }
  const add = mods.map((m) => "import " + m).concat(Object.entries(froms).map(([m, ns]) => "from " + m + " import " + ns.sort().join(", ")));
  if (!add.length) return code;
  // after a module docstring / __future__ / existing imports
  const lines = code.split("\n");
  let at = 0;
  for (let i = 0; i < lines.length; i++) if (/^(import |from )/.test(lines[i])) at = i + 1;
  lines.splice(at, 0, ...add.sort(), ...(at === 0 ? [""] : []));
  return lines.join("\n");
}

const TS_FROM = {
  "node:crypto": ["randomBytes", "createHmac", "createHash", "timingSafeEqual", "randomUUID", "scrypt", "scryptSync", "webcrypto"],
  "node:async_hooks": ["AsyncLocalStorage"],
  "node:util": ["promisify"],
  "node:net": ["isIP", "BlockList"],
};
const TS_TYPES = { express: ["Request", "Response", "NextFunction", "RequestHandler"] };

function tsImports(code) {
  const body = code.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/`(?:[^`\\]|\\.)*`/g, "``").replace(/(["'])(?:(?!\1)[^\\\n]|\\.)*\1/g, "''");
  const imported = new Set();
  for (const m of code.matchAll(/^import\s+(?:type\s+)?(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?(?:\*\s+as\s+(\w+))?\s+from/gm)) {
    if (m[1]) imported.add(m[1]);
    if (m[3]) imported.add(m[3]);
    (m[2] || "").split(",").forEach((x) => x.trim() && imported.add(x.trim().replace(/^type\s+/, "").split(/\s+as\s+/).pop()));
  }
  const declared = new Set([...body.matchAll(/\b(?:function|class|const|let|var|interface|type|enum)\s+(\w+)/g)].map((x) => x[1]));
  const add = [];
  const uses = (n) => new RegExp("(^|[^.\\w$])" + n + "\\b").test(body) && !imported.has(n) && !declared.has(n);
  for (const [from, names] of Object.entries(TS_FROM)) {
    const ns = names.filter(uses);
    if (ns.length) add.push("import { " + ns.join(", ") + ' } from "' + from + '";');
  }
  for (const [from, names] of Object.entries(TS_TYPES)) {
    const ns = names.filter((n) => uses(n) && new RegExp("[:<,(|]\\s*" + n + "\\b|\\b" + n + "\\s*[&|>]").test(body));
    if (ns.length) add.push("import type { " + ns.join(", ") + ' } from "' + from + '";');
  }
  if (!add.length) return code;
  const lines = code.split("\n");
  let at = 0;
  for (let i = 0; i < lines.length; i++) if (/^import\s/.test(lines[i])) at = i + 1;
  lines.splice(at, 0, ...add, ...(at === 0 ? [""] : []));
  return lines.join("\n");
}

export function withImports(lang, code) {
  if (lang === "Go") return goImports(code);
  if (lang === "Python") return pyImports(code);
  if (lang === "TypeScript") return tsImports(code);
  return code;
}
