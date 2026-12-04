import { after, append, rep, resolveCode } from "../lib/patch.js";

// The catalogue. Short, real, and typed. The real library will come from
// packages/registry and a database later; until then this file is the seed,
// and anything an admin changes is kept in the browser (see lib/store.js).
//
// A block has one variant per language, and any number of options. Options are
// toggles or selects; each choice carries a patch (see lib/patch.js) that is
// laid over the base code of the language the visitor picked.

// ---- tiny writing helpers: code goes in as plain blocks of text ----

const C = (s) => s.raw[0].replace(/^\n/, "").replace(/\n$/, "");
// Go is written with 4 spaces here and stored with tabs, like gofmt
const GO = (s) => C(s).replace(/^( {4})+/gm, (m) => "\t".repeat(m.length / 4));
const V = (filename, code, usage, tests) => ({ filename, code, usage, tests });

export const LANGUAGES = ["Go", "TypeScript", "Python", "Rust", "Java", "Ruby", "PHP", "C#", "Kotlin", "Swift"];
export const categories = ["All", "Auth", "Security", "Reliability", "Observability"];
export const languages = ["All", "Go", "TypeScript", "Python"];

export const categoryNotes = {
  Auth: "Hashing, tokens and sessions, done the boring, correct way.",
  Security: "The guards every HTTP service needs in front of it.",
  Reliability: "Retries, limits and breakers for when things go wrong.",
  Observability: "Logs and IDs that help you instead of leaking secrets.",
};

const toggle = (id, label, help, patches) => ({
  id,
  label,
  help,
  type: "toggle",
  default: "off",
  choices: [
    { id: "off", label: "Off" },
    { id: "on", label: "On" },
  ],
  patches,
});

const select = (id, label, help, choices, def, patches) => ({ id, label, help, type: "select", default: def, choices, patches });

// ---------------------------------------------------------------- 1. password hashing

const pwGo = V(
  "password.go",
  GO`
// Cost profile: OWASP minimum for interactive logins.
const (
    timeCost  = 2
    memoryKiB = 19 * 1024
    threads   = 1
    keyLen    = 32
)

var b64 = base64.RawStdEncoding

// Hash returns a PHC string, "$argon2id$v=19$m=19456,t=2,p=1$<salt>$<key>",
// the same format other Argon2 libraries read.
func Hash(pw string) (string, error) {
    salt := make([]byte, 16)
    if _, err := rand.Read(salt); err != nil {
        return "", err
    }
    key := derive(pw, salt, timeCost, memoryKiB, threads, keyLen)
    return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s", argon2.Version, memoryKiB, timeCost, threads, b64.EncodeToString(salt), b64.EncodeToString(key)), nil
}

// Verify reports whether pw matches. rehash is true when the hash was made
// with other cost settings: store a fresh Hash(pw) while you have the password.
func Verify(pw, encoded string) (ok, rehash bool) {
    parts := strings.Split(encoded, "$")
    if len(parts) != 6 || parts[1] != "argon2id" || parts[2] != fmt.Sprintf("v=%d", argon2.Version) {
        return false, false
    }
    var m, t uint32
    var p uint8
    if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &m, &t, &p); err != nil || m > 1<<21 || t > 16 || p == 0 {
        return false, false // a hash asking for absurd cost is refused, not computed
    }
    salt, err1 := b64.DecodeString(parts[4])
    key, err2 := b64.DecodeString(parts[5])
    if err1 != nil || err2 != nil || len(key) < 16 {
        return false, false
    }
    got := derive(pw, salt, t, m, p, uint32(len(key)))
    if subtle.ConstantTimeCompare(got, key) != 1 {
        return false, false
    }
    return true, m != memoryKiB || t != timeCost || p != threads
}

func derive(pw string, salt []byte, t, m uint32, p uint8, n uint32) []byte {
    input := []byte(pw)
    return argon2.IDKey(input, salt, t, m, p, n)
}`,
  GO`
hash, err := password.Hash(input)        // store this string
ok, rehash := password.Verify(input, hash)
if ok && rehash {
    // the cost profile changed since this hash was made: upgrade it now
    if fresh, err := password.Hash(input); err == nil {
        saveHash(user, fresh)
    }
}`,
  GO`
func init() { os.Setenv("PASSWORD_PEPPER", "test-pepper-0123456789") }

func TestHashVerify(t *testing.T) {
    hash, err := Hash("secret")
    if err != nil || !strings.HasPrefix(hash, "$argon2id$") {
        t.Fatal(hash, err)
    }
    if ok, rehash := Verify("secret", hash); !ok || rehash {
        t.Fatalf("ok=%v rehash=%v", ok, rehash)
    }
    if ok, _ := Verify("wrong", hash); ok {
        t.Fatal("expected mismatch")
    }
}

func TestSaltsDiffer(t *testing.T) {
    a, _ := Hash("secret")
    b, _ := Hash("secret")
    if a == b {
        t.Fatal("same hash twice")
    }
}

func TestAsksForRehashWhenCostChanges(t *testing.T) {
    salt := []byte("0123456789abcdef")
    old := fmt.Sprintf("$argon2id$v=19$m=8192,t=1,p=1$%s$%s", b64.EncodeToString(salt), b64.EncodeToString(derive("secret", salt, 1, 8192, 1, 32)))
    if ok, rehash := Verify("secret", old); !ok || !rehash {
        t.Fatalf("ok=%v rehash=%v", ok, rehash)
    }
}

func TestRefusesGarbageAndAbsurdCost(t *testing.T) {
    for _, h := range []string{"", "plain", "$argon2id$v=19$m=99999999,t=1,p=1$c2FsdA$a2V5", "$bcrypt$x$y$z$w"} {
        if ok, _ := Verify("secret", h); ok {
            t.Fatal("accepted " + h)
        }
    }
}`,
);

const pwTs = V(
  "password.ts",
  C`
import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb) as (pw: string | Buffer, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

// Cost profile: interactive logins.
const COST = { N: 2 ** 14, r: 8, p: 1 };
const KEY_LEN = 32;

/** "scrypt$N$r$p$<salt>$<key>": algorithm, cost and salt travel with the key. */
export async function hash(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(pw, salt, COST.N, COST.r, COST.p, KEY_LEN);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64"), key.toString("base64")].join("$");
}

/** Constant-time check. Garbage or absurd-cost hashes return false instead of throwing. */
export async function verify(pw: string, stored: string): Promise<boolean> {
  const p = parse(stored);
  if (!p) return false;
  const got = await derive(pw, p.salt, p.N, p.r, p.p, p.key.length);
  return timingSafeEqual(got, p.key);
}

/** True when stored was made with other cost settings: hash the password again after a good login. */
export function needsRehash(stored: string): boolean {
  const p = parse(stored);
  return !p || p.N !== COST.N || p.r !== COST.r || p.p !== COST.p;
}

function derive(pw: string, salt: Buffer, N: number, r: number, p: number, len: number): Promise<Buffer> {
  const input = pw;
  return scrypt(input, salt, len, { N, r, p, maxmem: 256 * N * r + 1024 * 1024 });
}

function parse(stored: string) {
  const [alg, n, r, p, salt, key] = String(stored).split("$");
  const [N, R, P] = [Number(n), Number(r), Number(p)];
  if (alg !== "scrypt" || !Number.isInteger(N) || !Number.isInteger(R) || !Number.isInteger(P)) return null;
  if (N < 2 || N > 2 ** 20 || (N & (N - 1)) !== 0 || R < 1 || R > 32 || P < 1 || P > 16) return null;
  const k = Buffer.from(key || "", "base64");
  return k.length >= 16 ? { N, r: R, p: P, salt: Buffer.from(salt || "", "base64"), key: k } : null;
}`,
  C`
const stored = await hash(input);          // store this string

if (await verify(input, user.passwordHash)) {
  if (needsRehash(user.passwordHash)) await saveHash(user, await hash(input));
}`,
  C`
process.env.PASSWORD_PEPPER ??= "test-pepper-0123456789";

test("verifies the right password only", async () => {
  const stored = await hash("secret");
  expect(stored.startsWith("scrypt$")).toBe(true);
  expect(await verify("secret", stored)).toBe(true);
  expect(await verify("wrong", stored)).toBe(false);
  expect(needsRehash(stored)).toBe(false);
});

test("salts differ", async () => {
  expect(await hash("secret")).not.toBe(await hash("secret"));
});

test("old cost settings ask for a rehash", () => {
  expect(needsRehash("scrypt$1024$8$1$c2FsdA==$" + Buffer.alloc(32).toString("base64"))).toBe(true);
});

test("garbage and absurd cost are refused, not computed", async () => {
  for (const h of ["", "plain", "scrypt$1073741824$8$1$c2FsdA==$" + Buffer.alloc(32).toString("base64"), "bcrypt$x$y$z$a$b"]) {
    expect(await verify("secret", h)).toBe(false);
  }
});`,
);

const pwPy = V(
  "password.py",
  C`
# Cost profile: interactive logins.
N, R, P = 2**14, 8, 1
KEY_LEN = 32


def hash_password(pw: str) -> str:
    """"scrypt$N$r$p$<salt>$<key>": algorithm, cost and salt travel with the key."""
    salt = os.urandom(16)
    key = _derive(pw, salt, N, R, P, KEY_LEN)
    return "$".join(["scrypt", str(N), str(R), str(P), _b64(salt), _b64(key)])


def verify_password(pw: str, stored: str) -> bool:
    """Constant-time check. Garbage or absurd-cost hashes return False instead of raising."""
    parsed = _parse(stored)
    if not parsed:
        return False
    n, r, p, salt, key = parsed
    return hmac.compare_digest(_derive(pw, salt, n, r, p, len(key)), key)


def needs_rehash(stored: str) -> bool:
    """True when stored was made with other cost settings: hash again after a good login."""
    parsed = _parse(stored)
    return not parsed or parsed[:3] != (N, R, P)


def _derive(pw, salt, n, r, p, length):
    data = pw.encode()
    return hashlib.scrypt(data, salt=salt, n=n, r=r, p=p, dklen=length, maxmem=256 * n * r + 1024 * 1024)


def _parse(stored):
    parts = str(stored).split("$")
    if len(parts) != 6 or parts[0] != "scrypt":
        return None
    try:
        n, r, p = int(parts[1]), int(parts[2]), int(parts[3])
        salt, key = base64.b64decode(parts[4]), base64.b64decode(parts[5])
    except ValueError:
        return None
    if not (2 <= n <= 2**20 and n & (n - 1) == 0 and 1 <= r <= 32 and 1 <= p <= 16 and len(key) >= 16):
        return None  # a hash asking for absurd cost is refused, not computed
    return n, r, p, salt, key


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode()`,
  C`
stored = hash_password(attempt)           # store this string

if verify_password(attempt, user.password_hash):
    if needs_rehash(user.password_hash):
        save_hash(user, hash_password(attempt))`,
  C`
os.environ.setdefault("PASSWORD_PEPPER", "test-pepper-0123456789")


def test_verifies_the_right_password_only():
    stored = hash_password("secret")
    assert stored.startswith("scrypt$")
    assert verify_password("secret", stored)
    assert not verify_password("wrong", stored)
    assert not needs_rehash(stored)


def test_salts_differ():
    assert hash_password("secret") != hash_password("secret")


def test_old_cost_asks_for_rehash():
    assert needs_rehash("scrypt$1024$8$1$c2FsdA==$" + base64.b64encode(bytes(32)).decode())


def test_garbage_and_absurd_cost_are_refused():
    for h in ["", "plain", "scrypt$1073741824$8$1$c2FsdA==$" + base64.b64encode(bytes(32)).decode(), "bcrypt$x$y$z$a$b"]:
        assert not verify_password("secret", h)`,
);

// ---------------------------------------------------------------- 2. jwt

const jwtTs = V(
  "jwt.ts",
  C`
const enc = new TextEncoder();
const dec = new TextDecoder();

export class JwtError extends Error {
  name = "JwtError";
}

// A 32+ byte secret, from your secret store. Runs on Node 20+, Deno, Bun and edge runtimes.
export async function importKey(secret: string | Uint8Array): Promise<CryptoKey> {
  const raw = typeof secret === "string" ? enc.encode(secret) : secret;
  if (raw.byteLength < 32) throw new JwtError("key must be at least 32 bytes");
  return crypto.subtle.importKey("raw", raw as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function sign(claims: Record<string, unknown>, key: CryptoKey, ttlSec = 900): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const data = head + "." + b64url(enc.encode(JSON.stringify({ ...claims, iat: now, exp: now + ttlSec })));
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return data + "." + b64url(new Uint8Array(sig));
}

// Throws JwtError unless the token is HS256, signed with this key, and in date.
export async function verify<T extends Record<string, unknown>>(token: string, key: CryptoKey, { skewSec = 30 } = {}): Promise<T & { iat: number; exp: number }> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new JwtError("malformed token");
  const [h, p, s] = parts;
  let header: { alg?: unknown };
  let claims: { exp?: unknown; nbf?: unknown };
  try {
    header = JSON.parse(dec.decode(unb64url(h)));
    claims = JSON.parse(dec.decode(unb64url(p)));
  } catch {
    throw new JwtError("malformed token");
  }
  // checked before the signature: closes "alg: none" and algorithm-confusion tricks
  if (header?.alg !== "HS256") throw new JwtError("bad algorithm");
  const ok = await crypto.subtle.verify("HMAC", key, unb64url(s) as BufferSource, enc.encode(h + "." + p));
  if (!ok) throw new JwtError("bad signature");
  const now = Math.floor(Date.now() / 1000);
  if (typeof claims?.exp !== "number" || now > claims.exp + skewSec) throw new JwtError("expired");
  if (typeof claims.nbf === "number" && now + skewSec < claims.nbf) throw new JwtError("not yet valid");
  return claims as T & { iat: number; exp: number };
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new JwtError("malformed token");
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}`,
  C`
const key = await importKey(process.env.JWT_SECRET!);

const token = await sign({ sub: user.id }, key, 15 * 60);
const claims = await verify<{ sub: string }>(token, key); // throws JwtError if expired or forged`,
  C`
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const SECRET = "0123456789abcdef0123456789abcdef";

test("round trip", async () => {
  const key = await importKey(SECRET);
  const claims = await verify(await sign({ sub: "u1" }, key), key);
  expect(claims.sub).toBe("u1");
});

test("rejects alg none", async () => {
  const key = await importKey(SECRET);
  const forged = b64({ alg: "none", typ: "JWT" }) + "." + b64({ sub: "admin", exp: 9e9 }) + ".";
  await expect(verify(forged, key)).rejects.toThrow("bad algorithm");
});

test("rejects a changed payload", async () => {
  const key = await importKey(SECRET);
  const [h, , s] = (await sign({ role: "member" }, key)).split(".");
  await expect(verify(h + "." + b64({ role: "admin", exp: 9e9 }) + "." + s, key)).rejects.toThrow("bad signature");
});

test("rejects expired tokens and other keys", async () => {
  const key = await importKey(SECRET);
  await expect(verify(await sign({}, key, -120), key)).rejects.toThrow("expired");
  const other = await importKey("another-secret-that-is-32-bytes!!");
  await expect(verify(await sign({}, key), other)).rejects.toThrow("bad signature");
});

test("refuses short keys", async () => {
  await expect(importKey("short")).rejects.toThrow("32 bytes");
});`,
);

const jwtGo = V(
  "jwt.go",
  GO`
var (
    ErrMalformed   = errors.New("jwt: malformed token")
    ErrAlgorithm   = errors.New("jwt: bad algorithm")
    ErrSignature   = errors.New("jwt: bad signature")
    ErrExpired     = errors.New("jwt: expired")
    ErrNotYetValid = errors.New("jwt: not yet valid")
)

const skew = 30 * time.Second

var b64 = base64.RawURLEncoding
var header = b64.EncodeToString([]byte("{\"alg\":\"HS256\",\"typ\":\"JWT\"}"))

// Sign returns an HS256 token with iat and exp set. claims is not modified.
func Sign(claims map[string]any, key []byte, ttl time.Duration) (string, error) {
    if len(key) < 32 {
        return "", errors.New("jwt: key must be at least 32 bytes")
    }
    now := time.Now().Unix()
    body := make(map[string]any, len(claims)+2)
    for k, v := range claims {
        body[k] = v
    }
    body["iat"], body["exp"] = now, now+int64(ttl/time.Second)
    payload, err := json.Marshal(body)
    if err != nil {
        return "", err
    }
    data := header + "." + b64.EncodeToString(payload)
    return data + "." + b64.EncodeToString(mac(key, data)), nil
}

// Verify returns the claims if the token is HS256, signed with key, and in date.
func Verify(token string, key []byte) (map[string]any, error) {
    parts := strings.Split(token, ".")
    if len(parts) != 3 {
        return nil, ErrMalformed
    }
    rawH, err1 := b64.DecodeString(parts[0])
    rawP, err2 := b64.DecodeString(parts[1])
    sig, err3 := b64.DecodeString(parts[2])
    if errors.Join(err1, err2, err3) != nil {
        return nil, ErrMalformed
    }
    var h map[string]any
    if json.Unmarshal(rawH, &h) != nil {
        return nil, ErrMalformed
    }
    // checked before the signature: closes "alg: none" and algorithm-confusion tricks
    if h["alg"] != "HS256" {
        return nil, ErrAlgorithm
    }
    if !hmac.Equal(sig, mac(key, parts[0]+"."+parts[1])) {
        return nil, ErrSignature
    }
    var claims map[string]any
    if json.Unmarshal(rawP, &claims) != nil {
        return nil, ErrMalformed
    }
    now := time.Now()
    exp, ok := claims["exp"].(float64)
    if !ok || now.After(time.Unix(int64(exp), 0).Add(skew)) {
        return nil, ErrExpired
    }
    if nbf, ok := claims["nbf"].(float64); ok && now.Add(skew).Before(time.Unix(int64(nbf), 0)) {
        return nil, ErrNotYetValid
    }
    return claims, nil
}

func mac(key []byte, data string) []byte {
    m := hmac.New(sha256.New, key)
    m.Write([]byte(data))
    return m.Sum(nil)
}`,
  GO`
token, err := jwt.Sign(map[string]any{"sub": user.ID}, key, 15*time.Minute)
claims, err := jwt.Verify(token, key) // jwt.ErrExpired, jwt.ErrSignature, ...`,
  GO`
var key = []byte("0123456789abcdef0123456789abcdef")

func enc(v any) string {
    b, _ := json.Marshal(v)
    return base64.RawURLEncoding.EncodeToString(b)
}

func TestRoundTrip(t *testing.T) {
    tok, err := Sign(map[string]any{"sub": "u1"}, key, time.Minute)
    if err != nil {
        t.Fatal(err)
    }
    claims, err := Verify(tok, key)
    if err != nil || claims["sub"] != "u1" {
        t.Fatalf("claims=%v err=%v", claims, err)
    }
}

func TestRejectsAlgNone(t *testing.T) {
    forged := enc(map[string]any{"alg": "none"}) + "." + enc(map[string]any{"sub": "admin", "exp": 9e9}) + "."
    if _, err := Verify(forged, key); !errors.Is(err, ErrAlgorithm) {
        t.Fatalf("got %v", err)
    }
}

func TestRejectsChangedPayload(t *testing.T) {
    tok, _ := Sign(map[string]any{"role": "member"}, key, time.Minute)
    p := strings.Split(tok, ".")
    forged := p[0] + "." + enc(map[string]any{"role": "admin", "exp": 9e9}) + "." + p[2]
    if _, err := Verify(forged, key); !errors.Is(err, ErrSignature) {
        t.Fatalf("got %v", err)
    }
}

func TestRejectsExpired(t *testing.T) {
    tok, _ := Sign(map[string]any{}, key, -2*time.Minute)
    if _, err := Verify(tok, key); !errors.Is(err, ErrExpired) {
        t.Fatalf("got %v", err)
    }
}

func TestDoesNotModifyClaims(t *testing.T) {
    in := map[string]any{"sub": "u1"}
    _, _ = Sign(in, key, time.Minute)
    if len(in) != 1 {
        t.Fatalf("Sign changed the caller's map: %v", in)
    }
}`,
);

const jwtPy = V(
  "jwt_tokens.py",
  C`
class JWTError(ValueError):
    pass


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(s: str) -> bytes:
    if not re.fullmatch(r"[A-Za-z0-9_-]*", s):
        raise JWTError("malformed token")
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def _mac(key: bytes, data: str) -> bytes:
    return hmac.new(key, data.encode(), hashlib.sha256).digest()


_HEADER = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())


def sign(claims: dict, key: bytes, ttl: int = 900) -> str:
    """An HS256 token with iat and exp set. key: 32+ random bytes."""
    if len(key) < 32:
        raise ValueError("JWT key must be at least 32 bytes")
    now = int(time.time())
    body = {**claims, "iat": now, "exp": now + ttl}
    data = _HEADER + "." + _b64(json.dumps(body, separators=(",", ":")).encode())
    return data + "." + _b64(_mac(key, data))


def verify(token: str, key: bytes, skew: int = 30) -> dict:
    """The claims, or JWTError unless the token is HS256, signed with key, and in date."""
    parts = token.split(".")
    if len(parts) != 3:
        raise JWTError("malformed token")
    try:
        header = json.loads(_unb64(parts[0]))
        claims = json.loads(_unb64(parts[1]))
        sig = _unb64(parts[2])
    except ValueError:
        raise JWTError("malformed token") from None
    # checked before the signature: closes "alg: none" and algorithm-confusion tricks
    if not isinstance(header, dict) or header.get("alg") != "HS256":
        raise JWTError("bad algorithm")
    if not hmac.compare_digest(sig, _mac(key, parts[0] + "." + parts[1])):
        raise JWTError("bad signature")
    exp = claims.get("exp") if isinstance(claims, dict) else None
    now = time.time()
    if not isinstance(exp, (int, float)) or now > exp + skew:
        raise JWTError("expired")
    nbf = claims.get("nbf")
    if isinstance(nbf, (int, float)) and now + skew < nbf:
        raise JWTError("not yet valid")
    return claims`,
  C`
token = sign({"sub": user.id}, KEY, ttl=15 * 60)
claims = verify(token, KEY)  # raises JWTError if expired or forged`,
  C`
KEY = b"0123456789abcdef0123456789abcdef"


def enc(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).rstrip(b"=").decode()


def test_round_trip():
    assert verify(sign({"sub": "u1"}, KEY), KEY)["sub"] == "u1"


def test_rejects_alg_none():
    forged = enc({"alg": "none"}) + "." + enc({"sub": "admin", "exp": 9e9}) + "."
    with pytest.raises(JWTError, match="bad algorithm"):
        verify(forged, KEY)


def test_rejects_changed_payload():
    h, _, s = sign({"role": "member"}, KEY).split(".")
    with pytest.raises(JWTError, match="bad signature"):
        verify(h + "." + enc({"role": "admin", "exp": 9e9}) + "." + s, KEY)


def test_rejects_expired_and_other_keys():
    with pytest.raises(JWTError, match="expired"):
        verify(sign({}, KEY, ttl=-120), KEY)
    with pytest.raises(JWTError, match="bad signature"):
        verify(sign({}, KEY), b"x" * 32)`,
);

// ---------------------------------------------------------------- 3. csrf

const csrfGo = V(
  "csrf.go",
  GO`
// Guard issues and checks CSRF tokens bound to the session. Tokens are
// HMAC-signed, so nothing is stored server-side.
type Guard struct {
    Key        []byte // 32+ random bytes from your secrets, not the session key
    CookieName string // your session cookie; "sid" if empty
}

// Token is what you put in forms (field "csrf_token") or send as X-CSRF-Token.
func (g *Guard) Token(sessionID string) string {
    m := hmac.New(sha256.New, g.Key)
    m.Write([]byte("csrf:" + sessionID))
    return base64.RawURLEncoding.EncodeToString(m.Sum(nil))
}

// Protect rejects unsafe requests that carry the session cookie without a valid
// token. Requests with no session cookie (API clients with bearer tokens) are not
// cookie-driven, so a forged cross-site request cannot ride them; they pass.
func (g *Guard) Protect(next http.Handler) http.Handler {
    if len(g.Key) < 32 {
        panic("csrf: Key must be at least 32 bytes")
    }
    name := g.CookieName
    if name == "" {
        name = "sid"
    }
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        switch r.Method {
        case http.MethodGet, http.MethodHead, http.MethodOptions, http.MethodTrace:
            next.ServeHTTP(w, r)
            return
        }
        c, err := r.Cookie(name)
        if err != nil || c.Value == "" {
            next.ServeHTTP(w, r)
            return
        }
        sent := r.Header.Get("X-CSRF-Token")
        if sent == "" {
            sent = r.PostFormValue("csrf_token")
        }
        if !hmac.Equal([]byte(sent), []byte(g.Token(c.Value))) {
            http.Error(w, "invalid CSRF token", http.StatusForbidden)
            return
        }
        next.ServeHTTP(w, r)
    })
}`,
  GO`
guard := &csrf.Guard{Key: []byte(os.Getenv("CSRF_KEY"))}

// in your templates: <input type="hidden" name="csrf_token" value="{{ .CSRF }}">
data.CSRF = guard.Token(sessionID)

http.ListenAndServe(":8080", guard.Protect(mux))`,
  GO`
var guard = &Guard{Key: []byte("0123456789abcdef0123456789abcdef")}
var ok = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })

func post(cookie, token string) int {
    req := httptest.NewRequest("POST", "/transfer", nil)
    if cookie != "" {
        req.AddCookie(&http.Cookie{Name: "sid", Value: cookie})
    }
    if token != "" {
        req.Header.Set("X-CSRF-Token", token)
    }
    rec := httptest.NewRecorder()
    guard.Protect(ok).ServeHTTP(rec, req)
    return rec.Code
}

func TestRejectsMissingToken(t *testing.T) {
    if got := post("abc", ""); got != 403 {
        t.Fatalf("got %d, want 403", got)
    }
}

func TestRejectsTokenForAnotherSession(t *testing.T) {
    if got := post("abc", guard.Token("someone-else")); got != 403 {
        t.Fatalf("got %d, want 403", got)
    }
}

func TestAcceptsValidToken(t *testing.T) {
    if got := post("abc", guard.Token("abc")); got != 200 {
        t.Fatalf("got %d, want 200", got)
    }
}

func TestBearerRequestsPass(t *testing.T) {
    if got := post("", ""); got != 200 {
        t.Fatalf("got %d, want 200", got)
    }
}`,
);

const csrfTs = V(
  "csrf.ts",
  C`
import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

const SAFE = new Set(["GET", "HEAD", "OPTIONS", "TRACE"]);

// The token for a session: put it in forms (field "csrf_token") or send it as X-CSRF-Token.
export function csrfToken(key: string | Buffer, sessionId: string): string {
  return createHmac("sha256", key).update("csrf:" + sessionId).digest("base64url");
}

// Rejects unsafe requests that carry the session cookie without a valid token.
// Requests with no session cookie (bearer-token API clients) are not
// cookie-driven, so they pass. Works with Express, Connect or plain node:http.
export function csrf(key: string | Buffer, { cookie = "sid" } = {}) {
  if (Buffer.byteLength(key) < 32) throw new Error("csrf: key must be at least 32 bytes");
  return (req: IncomingMessage & { body?: { csrf_token?: unknown } }, res: ServerResponse, next: () => void) => {
    if (SAFE.has(req.method ?? "GET")) return next();
    const sid = readCookie(req.headers.cookie, cookie);
    if (!sid) return next();
    const header = req.headers["x-csrf-token"];
    const sent = (Array.isArray(header) ? header[0] : header) ?? String(req.body?.csrf_token ?? "");
    const want = Buffer.from(csrfToken(key, sid));
    const got = Buffer.from(sent);
    if (got.length !== want.length || !timingSafeEqual(got, want)) {
      res.statusCode = 403;
      res.end("invalid CSRF token");
      return;
    }
    next();
  };
}

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try {
        return decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}`,
  C`
app.use(csrf(process.env.CSRF_KEY!));

// in your views
res.render("transfer", { csrf: csrfToken(process.env.CSRF_KEY!, req.session.id) });`,
  C`
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";

const KEY = "0123456789abcdef0123456789abcdef";

function post(headers: Record<string, string>) {
  const req = new IncomingMessage(new Socket());
  req.method = "POST";
  req.headers = headers;
  const res = new ServerResponse(req);
  let passed = false;
  csrf(KEY)(req, res, () => (passed = true));
  return passed ? 200 : res.statusCode;
}

test("rejects a cookie request with no token", () => {
  expect(post({ cookie: "sid=abc" })).toBe(403);
});

test("rejects a token minted for another session", () => {
  expect(post({ cookie: "sid=abc", "x-csrf-token": csrfToken(KEY, "other") })).toBe(403);
});

test("accepts the right token", () => {
  expect(post({ cookie: "sid=abc", "x-csrf-token": csrfToken(KEY, "abc") })).toBe(200);
});

test("bearer requests without the cookie pass", () => {
  expect(post({ authorization: "Bearer x" })).toBe(200);
});`,
);

const csrfPy = V(
  "csrf_guard.py",
  C`
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS", "TRACE"})


def csrf_token(key: bytes, session_id: str) -> str:
    """The token for a session: put it in forms (csrf_token) or send it as X-CSRF-Token."""
    if len(key) < 32:
        raise ValueError("csrf key must be at least 32 bytes")
    mac = hmac.new(key, b"csrf:" + session_id.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(mac).rstrip(b"=").decode()


def csrf_ok(key: bytes, method: str, session_id, sent) -> bool:
    """True if the request may go ahead.

    Safe methods pass. Requests without a session cookie are not cookie-driven
    (bearer-token API clients), so a forged cross-site request cannot ride them.
    """
    if method.upper() in SAFE_METHODS or not session_id:
        return True
    return hmac.compare_digest((sent or "").encode(), csrf_token(key, session_id).encode())`,
  C`
@app.before_request
def check_csrf():
    sent = request.headers.get("X-CSRF-Token") or request.form.get("csrf_token")
    if not csrf_ok(CSRF_KEY, request.method, request.cookies.get("sid"), sent):
        abort(403)

# in templates: <input type="hidden" name="csrf_token" value="{{ csrf_token(CSRF_KEY, session_id) }}">`,
  C`
KEY = b"0123456789abcdef0123456789abcdef"


def test_rejects_cookie_request_without_token():
    assert not csrf_ok(KEY, "POST", "abc", None)


def test_rejects_token_for_another_session():
    assert not csrf_ok(KEY, "POST", "abc", csrf_token(KEY, "other"))


def test_accepts_the_right_token():
    assert csrf_ok(KEY, "POST", "abc", csrf_token(KEY, "abc"))


def test_safe_methods_and_bearer_requests_pass():
    assert csrf_ok(KEY, "GET", "abc", None)
    assert csrf_ok(KEY, "POST", None, None)`,
);

// ---------------------------------------------------------------- 4. cors

const corsGo = V(
  "cors.go",
  GO`
// Allow returns middleware that lets exactly these origins call you from a browser.
// Preflights are answered here and never reach your handlers.
func Allow(origins ...string) func(http.Handler) http.Handler {
    ok := make(map[string]bool, len(origins))
    for _, o := range origins {
        ok[strings.ToLower(strings.TrimSuffix(o, "/"))] = true
    }
    const (
        methods = "GET, HEAD, POST, PUT, PATCH, DELETE"
        headers = "Content-Type, Authorization"
        maxAge  = "600" // seconds browsers may cache a preflight
    )
    return func(next http.Handler) http.Handler {
        return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
            h := w.Header()
            h.Add("Vary", "Origin") // even when refused, so caches never mix origins
            origin := r.Header.Get("Origin")
            allowed := origin != "" && ok[strings.ToLower(origin)]
            if allowed {
                h.Set("Access-Control-Allow-Origin", origin)
            }
            if r.Method != http.MethodOptions || r.Header.Get("Access-Control-Request-Method") == "" {
                next.ServeHTTP(w, r)
                return
            }
            h.Add("Vary", "Access-Control-Request-Method")
            h.Add("Vary", "Access-Control-Request-Headers")
            if allowed {
                h.Set("Access-Control-Allow-Methods", methods)
                h.Set("Access-Control-Allow-Headers", headers)
                h.Set("Access-Control-Max-Age", maxAge)
            }
            w.WriteHeader(http.StatusNoContent)
        })
    }
}`,
  GO`
handler := cors.Allow(
    "https://app.example.com",
    "https://admin.example.com",
)(mux)`,
  GO`
var ok = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })

func do(method, origin string, preflight bool) *httptest.ResponseRecorder {
    req := httptest.NewRequest(method, "/", nil)
    req.Header.Set("Origin", origin)
    if preflight {
        req.Header.Set("Access-Control-Request-Method", "PUT")
    }
    rec := httptest.NewRecorder()
    Allow("https://app.test")(ok).ServeHTTP(rec, req)
    return rec
}

func TestUnknownOriginGetsNothing(t *testing.T) {
    rec := do("GET", "https://evil.test", false)
    if rec.Header().Get("Access-Control-Allow-Origin") != "" {
        t.Fatal("leaked allow header")
    }
    if rec.Header().Get("Vary") != "Origin" {
        t.Fatal("missing Vary: Origin")
    }
}

func TestKnownOriginIsReflected(t *testing.T) {
    if got := do("GET", "https://app.test", false).Header().Get("Access-Control-Allow-Origin"); got != "https://app.test" {
        t.Fatalf("got %q", got)
    }
}

func TestPreflightIsAnsweredHere(t *testing.T) {
    rec := do("OPTIONS", "https://app.test", true)
    if rec.Code != http.StatusNoContent || rec.Header().Get("Access-Control-Allow-Methods") == "" {
        t.Fatalf("code=%d headers=%v", rec.Code, rec.Header())
    }
    if bad := do("OPTIONS", "https://evil.test", true); bad.Header().Get("Access-Control-Allow-Methods") != "" {
        t.Fatal("preflight allowed an unknown origin")
    }
}`,
);

const corsTs = V(
  "cors.ts",
  C`
import type { IncomingMessage, ServerResponse } from "node:http";

export interface CorsOptions {
  methods?: string[];
  headers?: string[];
  maxAgeSec?: number; // how long browsers may cache a preflight
}

// Exact-match origins only. Works as Express / Connect middleware or in a plain
// node server. Preflights are answered here and never reach your routes.
export function cors(
  allowed: string[],
  { methods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"], headers = ["Content-Type", "Authorization"], maxAgeSec = 600 }: CorsOptions = {},
) {
  const ok = new Set(allowed.map((o) => o.toLowerCase().replace(/\/$/, "")));
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    res.appendHeader("Vary", "Origin"); // even when refused, so caches never mix origins
    const origin = req.headers.origin;
    const allow = origin && ok.has(origin.toLowerCase()) ? origin : null;
    if (allow) {
      res.setHeader("Access-Control-Allow-Origin", allow);
    }
    if (req.method !== "OPTIONS" || req.headers["access-control-request-method"] === undefined) return next();
    res.appendHeader("Vary", "Access-Control-Request-Method, Access-Control-Request-Headers");
    if (allow) {
      res.setHeader("Access-Control-Allow-Methods", methods.join(", "));
      res.setHeader("Access-Control-Allow-Headers", headers.join(", "));
      res.setHeader("Access-Control-Max-Age", String(maxAgeSec));
    }
    res.statusCode = 204;
    res.end();
  };
}`,
  C`
app.use(cors(["https://app.example.com", "https://admin.example.com"]));`,
  C`
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";

function run(method: string, headers: Record<string, string>) {
  const req = new IncomingMessage(new Socket());
  req.method = method;
  req.headers = headers;
  const res = new ServerResponse(req);
  let nextCalled = false;
  cors(["https://app.test"])(req, res, () => (nextCalled = true));
  return { res, nextCalled };
}

test("unknown origin gets no allow header, but still Vary: Origin", () => {
  const { res, nextCalled } = run("GET", { origin: "https://evil.test" });
  expect(res.getHeader("access-control-allow-origin")).toBeUndefined();
  expect(String(res.getHeader("vary"))).toContain("Origin");
  expect(nextCalled).toBe(true);
});

test("known origin is reflected", () => {
  expect(run("GET", { origin: "https://app.test" }).res.getHeader("access-control-allow-origin")).toBe("https://app.test");
});

test("preflight is answered here", () => {
  const { res, nextCalled } = run("OPTIONS", { origin: "https://app.test", "access-control-request-method": "PUT" });
  expect(res.statusCode).toBe(204);
  expect(res.getHeader("access-control-allow-methods")).toBeDefined();
  expect(nextCalled).toBe(false);
});`,
);

const corsPy = V(
  "cors_allow.py",
  C`
class AllowOrigins:
    """WSGI middleware: only these exact origins may call you from a browser.

    Flask:  app.wsgi_app = AllowOrigins(app.wsgi_app, "https://app.example.com")
    Django: application = AllowOrigins(get_wsgi_application(), "https://app.example.com")
    """

    methods = "GET, HEAD, POST, PUT, PATCH, DELETE"
    headers = "Content-Type, Authorization"
    max_age = "600"  # seconds browsers may cache a preflight

    def __init__(self, app, *allowed):
        self.app = app
        self.ok = {o.lower().rstrip("/") for o in allowed}

    def __call__(self, environ, start_response):
        origin = environ.get("HTTP_ORIGIN", "")
        allowed = bool(origin) and origin.lower() in self.ok
        extra = [("Vary", "Origin")]  # even when refused, so caches never mix origins
        if allowed:
            extra.append(("Access-Control-Allow-Origin", origin))
        if environ.get("REQUEST_METHOD") == "OPTIONS" and "HTTP_ACCESS_CONTROL_REQUEST_METHOD" in environ:
            # a preflight: answer it here, never pass it to your views
            extra.append(("Vary", "Access-Control-Request-Method, Access-Control-Request-Headers"))
            if allowed:
                extra += [
                    ("Access-Control-Allow-Methods", self.methods),
                    ("Access-Control-Allow-Headers", self.headers),
                    ("Access-Control-Max-Age", self.max_age),
                ]
            start_response("204 No Content", extra)
            return [b""]

        def start(status, headers, exc_info=None):
            return start_response(status, list(headers) + extra, exc_info)

        return self.app(environ, start)`,
  C`
app.wsgi_app = AllowOrigins(app.wsgi_app, "https://app.example.com", "https://admin.example.com")`,
  C`
def app(environ, start_response):
    start_response("200 OK", [("Content-Type", "text/plain")])
    return [b"hi"]


def call(method, origin, preflight=False):
    environ = {"REQUEST_METHOD": method, "HTTP_ORIGIN": origin}
    if preflight:
        environ["HTTP_ACCESS_CONTROL_REQUEST_METHOD"] = "PUT"
    seen = {}

    def start_response(status, headers, exc_info=None):
        seen["status"], seen["headers"] = status, headers

    AllowOrigins(app, "https://app.test")(environ, start_response)
    return seen["status"], dict(seen["headers"])


def test_unknown_origin_gets_nothing():
    _, headers = call("GET", "https://evil.test")
    assert "Access-Control-Allow-Origin" not in headers
    assert headers["Vary"] == "Origin"


def test_known_origin_is_reflected():
    _, headers = call("GET", "https://app.test")
    assert headers["Access-Control-Allow-Origin"] == "https://app.test"


def test_preflight_is_answered_here():
    status, headers = call("OPTIONS", "https://app.test", preflight=True)
    assert status.startswith("204")
    assert "Access-Control-Allow-Methods" in headers
    _, bad = call("OPTIONS", "https://evil.test", preflight=True)
    assert "Access-Control-Allow-Methods" not in bad`,
);

// ---------------------------------------------------------------- 5. client ip

const ipGo = V(
  "clientip.go",
  GO`
// ParseTrustedProxies turns CIDRs ("10.0.0.0/8") or bare addresses into prefixes.
func ParseTrustedProxies(cidrs []string) ([]netip.Prefix, error) {
    out := make([]netip.Prefix, 0, len(cidrs))
    for _, c := range cidrs {
        if !strings.Contains(c, "/") {
            a, err := netip.ParseAddr(c)
            if err != nil {
                return nil, fmt.Errorf("trusted proxy %q: %w", c, err)
            }
            out = append(out, netip.PrefixFrom(a.Unmap(), a.Unmap().BitLen()))
            continue
        }
        p, err := netip.ParsePrefix(c)
        if err != nil {
            return nil, fmt.Errorf("trusted proxy %q: %w", c, err)
        }
        out = append(out, p.Masked())
    }
    return out, nil
}

// ClientIP returns a func that finds the real client behind your proxies.
// X-Forwarded-For is read from the right: your own proxies are skipped, and the
// first address that is not one of them is the client. If the direct peer is not
// a trusted proxy the header is ignored, because anyone can send it.
func ClientIP(trusted []netip.Prefix) func(*http.Request) netip.Addr {
    isTrusted := func(a netip.Addr) bool {
        for _, p := range trusted {
            if p.Contains(a) {
                return true
            }
        }
        return false
    }
    return func(r *http.Request) netip.Addr {
        peer := parseHost(r.RemoteAddr)
        if !peer.IsValid() || !isTrusted(peer) {
            return peer
        }
        hops := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
        for i := len(hops) - 1; i >= 0; i-- {
            a := parseHost(strings.TrimSpace(hops[i]))
            if !a.IsValid() {
                return peer // garbage in the chain: trust nothing left of it
            }
            if !isTrusted(a) {
                return a
            }
        }
        return peer
    }
}

// "1.2.3.4", "1.2.3.4:80", "[::1]:80", "fe80::1%eth0", "::ffff:1.2.3.4" -> a plain address
func parseHost(s string) netip.Addr {
    if ap, err := netip.ParseAddrPort(s); err == nil {
        return ap.Addr().WithZone("").Unmap()
    }
    a, err := netip.ParseAddr(strings.TrimSuffix(strings.TrimPrefix(s, "["), "]"))
    if err != nil {
        return netip.Addr{}
    }
    return a.WithZone("").Unmap()
}`,
  GO`
trusted, err := clientip.ParseTrustedProxies(cfg.TrustedCIDRs) // e.g. ["10.0.0.0/8"]
if err != nil {
    log.Fatal(err)
}
ipOf := clientip.ClientIP(trusted)

limiter.Take(ipOf(r).String())`,
  GO`
func req(peer, xff string) *http.Request {
    r := httptest.NewRequest("GET", "/", nil)
    r.RemoteAddr = peer
    if xff != "" {
        r.Header.Set("X-Forwarded-For", xff)
    }
    return r
}

func TestClientIP(t *testing.T) {
    trusted, err := ParseTrustedProxies([]string{"10.0.0.0/8", "fd00::/8"})
    if err != nil {
        t.Fatal(err)
    }
    find := ClientIP(trusted)
    cases := []struct{ name, peer, xff, want string }{
        {"forged leftmost is ignored", "10.0.0.2:443", "6.6.6.6, 203.0.113.9, 10.0.0.1", "203.0.113.9"},
        {"untrusted peer: header ignored", "198.51.100.7:5000", "1.1.1.1", "198.51.100.7"},
        {"no header", "10.0.0.2:443", "", "10.0.0.2"},
        {"ipv6 with port and zone", "[fd00::1]:443", "2001:db8::5", "2001:db8::5"},
        {"mapped ipv4 peer", "[::ffff:10.0.0.3]:80", "203.0.113.4", "203.0.113.4"},
        {"garbage stops the walk", "10.0.0.2:443", "203.0.113.9, nonsense", "10.0.0.2"},
    }
    for _, c := range cases {
        if got := find(req(c.peer, c.xff)).String(); got != c.want {
            t.Errorf("%s: got %s, want %s", c.name, got, c.want)
        }
    }
}`,
);

const ipTs = V(
  "client-ip.ts",
  C`
import { BlockList, isIP } from "node:net";

type Req = { socket: { remoteAddress?: string }; headers: Record<string, string | string[] | undefined> };

// Finds the real client behind your proxies. X-Forwarded-For is read from the
// right: your own proxies are skipped, and the first address that is not one of
// them is the client. If the direct peer is not trusted the header is ignored.
export function clientIp(trusted: string[]) {
  const list = new BlockList();
  for (const t of trusted) {
    const [addr, bits] = t.split("/");
    const v = isIP(addr);
    if (!v) throw new Error('trusted proxy "' + t + '" is not an address or CIDR');
    if (bits === undefined) list.addAddress(addr, v === 6 ? "ipv6" : "ipv4");
    else list.addSubnet(addr, Number(bits), v === 6 ? "ipv6" : "ipv4");
  }
  const isTrusted = (ip: string) => {
    const v = isIP(ip);
    return v !== 0 && list.check(ip, v === 6 ? "ipv6" : "ipv4");
  };
  return (req: Req): string => {
    const peer = normalize(req.socket.remoteAddress ?? "");
    if (!peer || !isTrusted(peer)) return peer; // anyone can send the header
    const raw = req.headers["x-forwarded-for"];
    const hops = (Array.isArray(raw) ? raw.join(",") : raw ?? "").split(",");
    for (let i = hops.length - 1; i >= 0; i--) {
      if (!hops[i].trim()) continue;
      const hop = normalize(hops[i]);
      if (!hop) return peer; // garbage in the chain: trust nothing left of it
      if (!isTrusted(hop)) return hop;
    }
    return peer;
  };
}

// "1.2.3.4:80", "[::1]:80", "fe80::1%eth0", "::ffff:1.2.3.4" -> a plain address, or "" if it is not one
export function normalize(raw: string): string {
  let s = raw.trim();
  const bracketed = s.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketed) s = bracketed[1];
  else if (/^[\d.]+:\d+$/.test(s)) s = s.slice(0, s.lastIndexOf(":"));
  s = s.replace(/%.*$/, "");
  if (/^::ffff:/i.test(s) && isIP(s.slice(7)) === 4) s = s.slice(7);
  return isIP(s) ? s : "";
}`,
  C`
const ipOf = clientIp(["10.0.0.0/8"]); // your load balancers
app.use((req, res, next) => (limiter.take(ipOf(req)) ? next() : res.sendStatus(429)));`,
  C`
const fakeReq = (peer: string, xff?: string) => ({ socket: { remoteAddress: peer }, headers: { "x-forwarded-for": xff } });
const find = clientIp(["10.0.0.0/8", "fd00::/8"]);

test("a forged leftmost address is ignored", () => {
  expect(find(fakeReq("10.0.0.2", "6.6.6.6, 203.0.113.9, 10.0.0.1"))).toBe("203.0.113.9");
});

test("an untrusted peer's header is ignored", () => {
  expect(find(fakeReq("198.51.100.7", "1.1.1.1"))).toBe("198.51.100.7");
});

test("mapped IPv4, IPv6 zones and ports are normalised", () => {
  expect(find(fakeReq("::ffff:10.0.0.3", "203.0.113.4:5555"))).toBe("203.0.113.4");
  expect(normalize("[fe80::1%eth0]:443")).toBe("fe80::1");
});

test("garbage stops the walk", () => {
  expect(find(fakeReq("10.0.0.2", "203.0.113.9, nonsense"))).toBe("10.0.0.2");
});`,
);

const ipPy = V(
  "client_ip.py",
  C`
def client_ip(trusted_cidrs):
    """Return find(peer, forwarded) -> the real client behind your proxies.

    X-Forwarded-For is read from the right: your own proxies are skipped, and the
    first address that is not one of them is the client. If the direct peer is
    not trusted the header is ignored, because anyone can send it.
    """
    nets = [ipaddress.ip_network(c, strict=False) for c in trusted_cidrs]

    def is_trusted(ip):
        return any(ip.version == n.version and ip in n for n in nets)

    def find(peer: str, forwarded: str = "") -> str:
        peer_ip = _parse(peer)
        if peer_ip is None or not is_trusted(peer_ip):
            return str(peer_ip) if peer_ip else ""
        for hop in reversed([h for h in forwarded.split(",") if h.strip()]):
            ip = _parse(hop)
            if ip is None:
                return str(peer_ip)  # garbage in the chain: trust nothing left of it
            if not is_trusted(ip):
                return str(ip)
        return str(peer_ip)

    return find


def _parse(raw):
    """'1.2.3.4:80', '[::1]:80', 'fe80::1%eth0', '::ffff:1.2.3.4' -> ip_address, or None."""
    s = raw.strip()
    if s.startswith("["):
        s = s[1 : s.find("]")] if "]" in s else s
    elif s.count(":") == 1:
        s = s.split(":")[0]
    s = s.split("%")[0]
    try:
        ip = ipaddress.ip_address(s)
    except ValueError:
        return None
    return ip.ipv4_mapped if ip.version == 6 and ip.ipv4_mapped else ip`,
  C`
ip_of = client_ip(["10.0.0.0/8"])  # your load balancers
limiter.take(ip_of(request.remote_addr, request.headers.get("X-Forwarded-For", "")))`,
  C`
find = client_ip(["10.0.0.0/8", "fd00::/8"])


def test_forged_leftmost_is_ignored():
    assert find("10.0.0.2", "6.6.6.6, 203.0.113.9, 10.0.0.1") == "203.0.113.9"


def test_untrusted_peer_header_is_ignored():
    assert find("198.51.100.7", "1.1.1.1") == "198.51.100.7"


def test_ports_zones_and_mapped_addresses():
    assert find("::ffff:10.0.0.3", "203.0.113.4:5555") == "203.0.113.4"
    assert find("[fd00::1]:443", "2001:db8::5") == "2001:db8::5"


def test_garbage_stops_the_walk():
    assert find("10.0.0.2", "203.0.113.9, nonsense") == "10.0.0.2"`,
);

// ---------------------------------------------------------------- 6. retry

const retryTs = V(
  "retry.ts",
  C`
export interface RetryOptions {
  attempts?: number; // total tries, the first one included
  baseMs?: number;
  maxMs?: number;
  signal?: AbortSignal;
  shouldRetry?: (err: unknown) => boolean;
}

// Worth retrying: network errors, 408, 429 and 5xx. A 400 or 401 will fail the same way again.
export function isTransient(err: unknown): boolean {
  const e = err as { status?: number; response?: { status?: number } } | null;
  const status = e?.status ?? e?.response?.status;
  return status === undefined || status === 408 || status === 429 || status >= 500;
}

export async function retry<T>(
  fn: (attempt: number) => Promise<T>,
  { attempts = 5, baseMs = 200, maxMs = 30_000, signal, shouldRetry = isTransient }: RetryOptions = {},
): Promise<T> {
  for (let i = 0; ; i++) {
    signal?.throwIfAborted();
    try {
      return await fn(i);
    } catch (err) {
      // out of attempts, or an error retrying cannot fix: rethrow it unchanged
      if (i + 1 >= attempts || !shouldRetry(err)) throw err;
      // failed, but worth another try
      const delay = Math.min(maxMs, baseMs * 2 ** i);
      await sleep(delay, signal);
    }
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    }, ms);
    signal?.addEventListener("abort", stop, { once: true });
  });
}`,
  C`
const user = await retry(() => api.getUser(id), {
  attempts: 4,
  baseMs: 250,
  signal: AbortSignal.timeout(10_000), // give up on the whole thing after 10s
});`,
  C`
const err = (status?: number) => Object.assign(new Error("boom"), { status });

test("succeeds on the third try", async () => {
  let n = 0;
  const fn = async () => (++n < 3 ? Promise.reject(err(503)) : "ok");
  await expect(retry(fn, { baseMs: 1 })).resolves.toBe("ok");
  expect(n).toBe(3);
});

test("does not retry a 400", async () => {
  let n = 0;
  await expect(retry(async () => { n++; throw err(400); }, { baseMs: 1 })).rejects.toThrow("boom");
  expect(n).toBe(1);
});

test("gives up after the last attempt without waiting again", async () => {
  const t = Date.now();
  await expect(retry(async () => { throw err(503); }, { attempts: 2, baseMs: 200 })).rejects.toThrow();
  expect(Date.now() - t).toBeLessThan(400); // one wait of 200ms, not two
});`,
);

const retryGo = V(
  "retry.go",
  GO`
// Retry calls fn until it succeeds, ctx is done, or the attempts run out.
// Wrap an error with Permanent to stop at once: bad input, 4xx, auth failures.
func Retry(ctx context.Context, attempts int, base time.Duration, fn func(context.Context) error) error {
    const maxDelay = 30 * time.Second
    var err error
    for i := 0; i < attempts; i++ {
        if err = fn(ctx); err == nil {
            return nil
        }
        var p *permanentError
        if errors.As(err, &p) {
            return p.err
        }
        if i == attempts-1 {
            break // out of attempts: no point waiting again
        }
        // failed, but worth another try
        delay := time.Duration(math.Min(float64(maxDelay), float64(base)*math.Pow(2, float64(i))))
        t := time.NewTimer(delay)
        select {
        case <-ctx.Done():
            t.Stop()
            return errors.Join(ctx.Err(), err)
        case <-t.C:
        }
    }
    return err
}

// Permanent marks an error that retrying cannot fix.
func Permanent(err error) error { return &permanentError{err} }

type permanentError struct{ err error }

func (p *permanentError) Error() string { return p.err.Error() }
func (p *permanentError) Unwrap() error { return p.err }`,
  GO`
ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
defer cancel()
err := retry.Retry(ctx, 4, 250*time.Millisecond, func(ctx context.Context) error {
    res, err := client.Do(req.WithContext(ctx))
    if err != nil {
        return err // network error: try again
    }
    defer res.Body.Close()
    if res.StatusCode >= 400 && res.StatusCode < 500 {
        return retry.Permanent(fmt.Errorf("status %d", res.StatusCode))
    }
    return nil
})`,
  GO`
func TestSucceedsOnThirdTry(t *testing.T) {
    n := 0
    err := Retry(context.Background(), 5, time.Millisecond, func(context.Context) error {
        if n++; n < 3 {
            return errors.New("no")
        }
        return nil
    })
    if err != nil || n != 3 {
        t.Fatalf("err=%v n=%d", err, n)
    }
}

func TestPermanentStopsAtOnce(t *testing.T) {
    n := 0
    bad := errors.New("bad request")
    err := Retry(context.Background(), 5, time.Millisecond, func(context.Context) error {
        n++
        return Permanent(bad)
    })
    if !errors.Is(err, bad) || n != 1 {
        t.Fatalf("err=%v n=%d", err, n)
    }
}

func TestNoWaitAfterLastAttempt(t *testing.T) {
    start := time.Now()
    _ = Retry(context.Background(), 2, 100*time.Millisecond, func(context.Context) error { return errors.New("no") })
    if d := time.Since(start); d > 190*time.Millisecond {
        t.Fatalf("took %v: waited after the last attempt", d)
    }
}

func TestStopsWhenContextEnds(t *testing.T) {
    ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
    defer cancel()
    err := Retry(ctx, 10, time.Second, func(context.Context) error { return errors.New("no") })
    if !errors.Is(err, context.DeadlineExceeded) {
        t.Fatalf("err=%v", err)
    }
}`,
);

const retryPy = V(
  "retry.py",
  C`
class Permanent(Exception):
    """Raise this (or raise ... from err) to stop retrying: bad input, 4xx, auth errors."""


def retry(fn, attempts=5, base=0.2, cap=30.0, retry_on=(Exception,)):
    """Call fn() until it returns, the attempts run out, or it raises Permanent."""
    for i in range(attempts):
        try:
            return fn()
        except Permanent:
            raise
        except retry_on:
            if i == attempts - 1:
                raise  # out of attempts: the last error, unchanged
            # failed, but worth another try
            delay = min(cap, base * 2 ** i)
            time.sleep(delay)`,
  C`
def get_user():
    res = session.get(f"{API}/users/{user_id}", timeout=5)
    if 400 <= res.status_code < 500:
        raise Permanent(f"status {res.status_code}")
    res.raise_for_status()
    return res.json()

user = retry(get_user, attempts=4, base=0.25)`,
  C`
import time as _time

import pytest


def test_succeeds_on_third_try():
    calls = []

    def flaky():
        calls.append(1)
        if len(calls) < 3:
            raise RuntimeError("no")
        return "ok"

    assert retry(flaky, base=0.001) == "ok"
    assert len(calls) == 3


def test_permanent_is_not_retried():
    calls = []

    def bad():
        calls.append(1)
        raise Permanent("bad request")

    with pytest.raises(Permanent):
        retry(bad, base=0.001)
    assert len(calls) == 1


def test_no_wait_after_last_attempt():
    start = _time.monotonic()
    with pytest.raises(RuntimeError):
        retry(lambda: (_ for _ in ()).throw(RuntimeError("no")), attempts=2, base=0.1)
    assert _time.monotonic() - start < 0.19`,
);

const retryOptions = [
  toggle("jitter", "Add jitter", "Spread retries out so many clients don't hit a recovering service together.", {
    TypeScript: { on: [rep(retryTs.code, "await sleep(delay, signal);", "await sleep(delay / 2 + Math.random() * (delay / 2), signal); // equal jitter")] },
    Go: { on: [rep(retryGo.code, "t := time.NewTimer(delay)", "t := time.NewTimer(delay/2 + rand.N(delay/2+1)) // equal jitter")] },
    Python: { on: [rep(retryPy.code, "time.sleep(delay)", "time.sleep(delay / 2 + random.uniform(0, delay / 2))  # equal jitter")] },
  }),
  toggle("log", "Log each failure", "Print a line every time an attempt fails and will be retried.", {
    TypeScript: { on: [after(retryTs.code, "// failed, but worth another try", "console.warn(`attempt ${i + 1} failed, retrying`, err);")] },
    Go: { on: [after(retryGo.code, "// failed, but worth another try", 'log.Printf("attempt %d failed, retrying: %v", i+1, err)')] },
    Python: { on: [after(retryPy.code, "# failed, but worth another try", 'logging.warning("attempt %d failed, retrying", i + 1, exc_info=True)')] },
  }),
  select(
    "strategy",
    "Backoff",
    "How long to wait between attempts.",
    [
      { id: "exponential", label: "Exponential" },
      { id: "linear", label: "Linear" },
      { id: "fixed", label: "Fixed" },
    ],
    "exponential",
    {
      TypeScript: {
        linear: [rep(retryTs.code, "const delay = Math.min(maxMs, baseMs * 2 ** i);", "const delay = Math.min(maxMs, baseMs * (i + 1));")],
        fixed: [rep(retryTs.code, "const delay = Math.min(maxMs, baseMs * 2 ** i);", "const delay = baseMs;")],
      },
      Go: {
        linear: [rep(retryGo.code, "delay := time.Duration(math.Min(float64(maxDelay), float64(base)*math.Pow(2, float64(i))))", "delay := min(maxDelay, base*time.Duration(i+1))")],
        fixed: [rep(retryGo.code, "delay := time.Duration(math.Min(float64(maxDelay), float64(base)*math.Pow(2, float64(i))))", "delay := base")],
      },
      Python: {
        linear: [rep(retryPy.code, "delay = min(cap, base * 2 ** i)", "delay = min(cap, base * (i + 1))")],
        fixed: [rep(retryPy.code, "delay = min(cap, base * 2 ** i)", "delay = base")],
      },
    },
  ),
];


// ---------------------------------------------------------------- 7. token bucket

const bucketTs = V(
  "token-bucket.ts",
  C`
/** One bucket per key (IP, user id, API key). Memory stays bounded: idle buckets are swept. */
export class RateLimiter {
  private buckets = new Map<string, TokenBucket>();

  constructor(
    private capacity: number,
    private refillPerSec: number,
    private maxKeys = 10_000,
    private now: () => number = Date.now,
  ) {}

  take(key: string, cost = 1): boolean {
    return this.bucket(key).take(cost);
  }

  bucket(key: string): TokenBucket {
    let b = this.buckets.get(key);
    if (!b) {
      if (this.buckets.size >= this.maxKeys) this.sweep();
      b = new TokenBucket(this.capacity, this.refillPerSec, this.now);
      this.buckets.set(key, b);
    }
    return b;
  }

  private sweep(): void {
    for (const [k, b] of this.buckets) if (b.isFull()) this.buckets.delete(k);
    // still full of fresh keys (someone is rotating them): forget the oldest
    for (const k of this.buckets.keys()) {
      if (this.buckets.size < this.maxKeys) break;
      this.buckets.delete(k);
    }
  }
}

/** Bursts of up to capacity, refilling at refillPerSec tokens per second. */
export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    private capacity: number,
    private refillPerSec: number,
    private now: () => number = Date.now,
  ) {
    if (!(capacity > 0) || !(refillPerSec > 0)) throw new RangeError("capacity and refillPerSec must be > 0");
    this.tokens = capacity;
    this.last = now();
  }

  take(cost = 1): boolean {
    this.refill();
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }

  isFull(): boolean {
    this.refill();
    return this.tokens >= this.capacity;
  }

  private refill(): void {
    const t = this.now();
    this.tokens = Math.min(this.capacity, this.tokens + (Math.max(0, t - this.last) / 1000) * this.refillPerSec);
    this.last = t;
  }
}`,
  C`
const perIp = new RateLimiter(5, 5 / 60); // bursts of 5, then 5 a minute, per IP

app.post("/login", (req, res, next) => (perIp.take(req.ip) ? next() : res.status(429).end()));`,
  C`
function clock() {
  let t = 1_000_000;
  return { now: () => t, tick: (ms: number) => (t += ms) };
}

test("allows a burst, then refuses", () => {
  const c = clock();
  const b = new TokenBucket(3, 1, c.now);
  expect([b.take(), b.take(), b.take(), b.take()]).toEqual([true, true, true, false]);
});

test("refills over time, never past capacity", () => {
  const c = clock();
  const b = new TokenBucket(2, 1, c.now);
  b.take();
  b.take();
  c.tick(1000);
  expect(b.take()).toBe(true);
  expect(b.take()).toBe(false);
  c.tick(60_000);
  expect([b.take(), b.take(), b.take()]).toEqual([true, true, false]);
});

test("keys are limited separately and memory stays bounded", () => {
  const c = clock();
  const l = new RateLimiter(1, 1, 3, c.now);
  expect([l.take("a"), l.take("a"), l.take("b")]).toEqual([true, false, true]);
  for (let i = 0; i < 100; i++) l.take("k" + i);
  expect((l as any).buckets.size).toBeLessThanOrEqual(3);
});`,
);

const bucketGo = V(
  "bucket.go",
  GO`
// Bucket allows bursts of up to capacity, refilling at rate tokens per second.
type Bucket struct {
    mu       sync.Mutex
    tokens   float64
    capacity float64
    rate     float64
    last     time.Time
    now      func() time.Time
}

func New(capacity, perSecond float64) *Bucket {
    if capacity <= 0 || perSecond <= 0 {
        panic("ratelimit: capacity and perSecond must be > 0")
    }
    return &Bucket{tokens: capacity, capacity: capacity, rate: perSecond, last: time.Now(), now: time.Now}
}

func (b *Bucket) Take(cost float64) bool {
    b.mu.Lock()
    defer b.mu.Unlock()
    b.refill()
    if b.tokens < cost {
        return false
    }
    b.tokens -= cost
    return true
}

func (b *Bucket) full() bool {
    b.mu.Lock()
    defer b.mu.Unlock()
    b.refill()
    return b.tokens >= b.capacity
}

func (b *Bucket) refill() {
    t := b.now()
    if d := t.Sub(b.last).Seconds(); d > 0 {
        b.tokens = math.Min(b.capacity, b.tokens+d*b.rate)
    }
    b.last = t
}

// Limiter keeps one Bucket per key (IP, user id, API key). Memory stays bounded: idle buckets are swept.
type Limiter struct {
    mu       sync.Mutex
    buckets  map[string]*Bucket
    capacity float64
    rate     float64
    MaxKeys  int
}

func NewLimiter(capacity, perSecond float64) *Limiter {
    return &Limiter{buckets: map[string]*Bucket{}, capacity: capacity, rate: perSecond, MaxKeys: 10000}
}

func (l *Limiter) Allow(key string) bool { return l.Bucket(key).Take(1) }

func (l *Limiter) Bucket(key string) *Bucket {
    l.mu.Lock()
    defer l.mu.Unlock()
    b, ok := l.buckets[key]
    if !ok {
        if len(l.buckets) >= l.MaxKeys {
            l.sweep()
        }
        b = New(l.capacity, l.rate)
        l.buckets[key] = b
    }
    return b
}

func (l *Limiter) sweep() {
    for k, b := range l.buckets {
        if b.full() {
            delete(l.buckets, k)
        }
    }
    // still full of fresh keys (someone is rotating them): forget some at random
    for k := range l.buckets {
        if len(l.buckets) < l.MaxKeys {
            break
        }
        delete(l.buckets, k)
    }
}`,
  GO`
perIP := ratelimit.NewLimiter(5, 5.0/60) // bursts of 5, then 5 a minute, per IP

if !perIP.Allow(clientIP) {
    http.Error(w, "slow down", http.StatusTooManyRequests)
    return
}`,
  GO`
type fakeClock struct{ t time.Time }

func (c *fakeClock) now() time.Time { return c.t }

func newFake(capacity, rate float64) (*Bucket, *fakeClock) {
    c := &fakeClock{t: time.Unix(1000, 0)}
    b := New(capacity, rate)
    b.now, b.last = c.now, c.t
    return b, c
}

func TestBurstThenRefuse(t *testing.T) {
    b, _ := newFake(3, 1)
    for i := 0; i < 3; i++ {
        if !b.Take(1) {
            t.Fatal("burst refused")
        }
    }
    if b.Take(1) {
        t.Fatal("expected refusal")
    }
}

func TestRefillsButNotPastCapacity(t *testing.T) {
    b, c := newFake(2, 1)
    b.Take(1)
    b.Take(1)
    c.t = c.t.Add(time.Second)
    if !b.Take(1) || b.Take(1) {
        t.Fatal("expected exactly one token after 1s")
    }
    c.t = c.t.Add(time.Minute)
    if !b.Take(2) || b.Take(1) {
        t.Fatal("capacity not respected")
    }
}

func TestKeysAreSeparateAndBounded(t *testing.T) {
    l := NewLimiter(1, 1)
    l.MaxKeys = 3
    if !l.Allow("a") || l.Allow("a") || !l.Allow("b") {
        t.Fatal("keys not separate")
    }
    for i := 0; i < 100; i++ {
        l.Allow(fmt.Sprint("k", i))
    }
    if len(l.buckets) > 3 {
        t.Fatalf("%d buckets", len(l.buckets))
    }
}

func TestConcurrentTakesNeverOverspend(t *testing.T) {
    b, _ := newFake(100, 1)
    var wg sync.WaitGroup
    var got atomic.Int64
    for i := 0; i < 500; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            if b.Take(1) {
                got.Add(1)
            }
        }()
    }
    wg.Wait()
    if got.Load() != 100 {
        t.Fatalf("granted %d of 100", got.Load())
    }
}`,
);

const bucketPy = V(
  "token_bucket.py",
  C`
class RateLimiter:
    """One bucket per key (IP, user id, API key). Memory stays bounded: idle buckets are swept."""

    def __init__(self, capacity: float, refill_per_sec: float, max_keys: int = 10_000, now=time.monotonic):
        self.capacity, self.rate, self.max_keys, self.now = capacity, refill_per_sec, max_keys, now
        self.buckets = {}
        self.lock = threading.Lock()

    def take(self, key: str, cost: float = 1) -> bool:
        return self.bucket(key).take(cost)

    def bucket(self, key: str) -> "TokenBucket":
        with self.lock:
            b = self.buckets.get(key)
            if b is None:
                if len(self.buckets) >= self.max_keys:
                    self._sweep()
                b = self.buckets[key] = TokenBucket(self.capacity, self.rate, self.now)
            return b

    def _sweep(self):
        for k in [k for k, b in self.buckets.items() if b.is_full()]:
            del self.buckets[k]
        # still full of fresh keys (someone is rotating them): forget the oldest
        for k in list(self.buckets)[: max(0, len(self.buckets) - self.max_keys + 1)]:
            del self.buckets[k]


class TokenBucket:
    """Bursts of up to capacity, refilling at refill_per_sec tokens per second. Thread-safe."""

    def __init__(self, capacity: float, refill_per_sec: float, now=time.monotonic):
        if capacity <= 0 or refill_per_sec <= 0:
            raise ValueError("capacity and refill_per_sec must be > 0")
        self.capacity, self.rate, self.now = capacity, refill_per_sec, now
        self.tokens, self.last = capacity, now()
        self.lock = threading.Lock()

    def take(self, cost: float = 1) -> bool:
        with self.lock:
            self._refill()
            if self.tokens < cost:
                return False
            self.tokens -= cost
            return True

    def is_full(self) -> bool:
        with self.lock:
            self._refill()
            return self.tokens >= self.capacity

    def _refill(self):
        t = self.now()
        self.tokens = min(self.capacity, self.tokens + max(0.0, t - self.last) * self.rate)
        self.last = t`,
  C`
per_ip = RateLimiter(5, 5 / 60)  # bursts of 5, then 5 a minute, per IP

if not per_ip.take(client_ip):
    abort(429)`,
  C`
class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def test_burst_then_refuse():
    b = TokenBucket(3, 1, Clock())
    assert [b.take(), b.take(), b.take(), b.take()] == [True, True, True, False]


def test_refills_but_not_past_capacity():
    c = Clock()
    b = TokenBucket(2, 1, c)
    b.take(), b.take()
    c.t += 1
    assert [b.take(), b.take()] == [True, False]
    c.t += 60
    assert [b.take(), b.take(), b.take()] == [True, True, False]


def test_keys_are_separate_and_bounded():
    limiter = RateLimiter(1, 1, max_keys=3, now=Clock())
    assert [limiter.take("a"), limiter.take("a"), limiter.take("b")] == [True, False, True]
    for i in range(100):
        limiter.take("k%d" % i)
    assert len(limiter.buckets) <= 3`,
);

const bucketOptions = [
  toggle("retry-after", "Add retryAfter()", "Tell callers how long to wait before the next request will succeed (for a Retry-After header).", {
    TypeScript: {
      on: [
        append(
          bucketTs.code,
          ["", "  /** ms until take(cost) would succeed; 0 if it would now. */", "  retryAfter(cost = 1): number {", "    this.refill();", "    return Math.ceil((Math.max(0, cost - this.tokens) / this.refillPerSec) * 1000);", "  }"],
          true,
        ),
      ],
    },
    Go: {
      on: [
        append(bucketGo.code, [
          "",
          "// RetryAfter is how long until Take(cost) would succeed; 0 if it would now.",
          "func (b *Bucket) RetryAfter(cost float64) time.Duration {",
          "\tb.mu.Lock()",
          "\tdefer b.mu.Unlock()",
          "\tb.refill()",
          "\treturn time.Duration(math.Max(0, cost-b.tokens) / b.rate * float64(time.Second))",
          "}",
        ]),
      ],
    },
    Python: {
      on: [
        append(bucketPy.code, [
          "",
          "    def retry_after(self, cost: float = 1) -> float:",
          '        """Seconds until take(cost) would succeed; 0 if it would now."""',
          "        with self.lock:",
          "            self._refill()",
          "            return max(0.0, cost - self.tokens) / self.rate",
        ]),
      ],
    },
  }),
];

// ---------------------------------------------------------------- 8. circuit breaker

const breakerTs = V(
  "breaker.ts",
  C`
export class CircuitOpenError extends Error {
  constructor(readonly retryInMs: number) {
    super("circuit open");
    this.name = "CircuitOpenError";
  }
}

export type CircuitState = "closed" | "open" | "half-open";

// Stops calling a dependency after "limit" failures in a row, then lets exactly
// one probe through every "coolMs" until a call succeeds.
export class Breaker {
  private state: CircuitState = "closed";
  private fails = 0;
  private openedAt = 0;

  constructor(
    private readonly limit = 5,
    private readonly coolMs = 10_000,
  ) {}

  get status(): CircuitState {
    return this.state === "open" && Date.now() - this.openedAt >= this.coolMs ? "half-open" : this.state;
  }

  async call<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      const left = this.coolMs - (Date.now() - this.openedAt);
      if (left > 0) throw new CircuitOpenError(left);
      this.state = "half-open"; // cool-down over: this call is the probe
    } else if (this.state === "half-open") {
      throw new CircuitOpenError(0); // a probe is already in flight
    }
    const probing = this.state === "half-open";
    try {
      const out = await fn();
      this.state = "closed";
      this.fails = 0;
      return out;
    } catch (err) {
      if (probing || ++this.fails >= this.limit) {
        this.state = "open";
        this.openedAt = Date.now();
      }
      throw err;
    }
  }
}`,
  C`
const payments = new Breaker(5, 30_000);

try {
  await payments.call(() => stripe.charges.create(order));
} catch (err) {
  if (err instanceof CircuitOpenError) return showRetryLater(err.retryInMs);
  throw err;
}`,
  C`
const fail = () => Promise.reject(new Error("down"));
const ok = () => Promise.resolve("ok");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("opens after the limit and fails fast", async () => {
  const b = new Breaker(2, 1000);
  await b.call(fail).catch(() => {});
  await b.call(fail).catch(() => {});
  await expect(b.call(ok)).rejects.toThrow("circuit open");
  expect(b.status).toBe("open");
});

test("lets one probe through after the cool-down, then closes", async () => {
  const b = new Breaker(1, 20);
  await b.call(fail).catch(() => {});
  await wait(30);
  expect(b.status).toBe("half-open");
  await expect(b.call(ok)).resolves.toBe("ok");
  expect(b.status).toBe("closed");
});

test("a failed probe opens it again", async () => {
  const b = new Breaker(3, 20);
  for (let i = 0; i < 3; i++) await b.call(fail).catch(() => {});
  await wait(30);
  await b.call(fail).catch(() => {});
  await expect(b.call(ok)).rejects.toThrow("circuit open");
});

test("only one probe at a time", async () => {
  const b = new Breaker(1, 10);
  await b.call(fail).catch(() => {});
  await wait(15);
  const slow = b.call(() => wait(20).then(() => "ok"));
  await expect(b.call(ok)).rejects.toThrow("circuit open");
  await expect(slow).resolves.toBe("ok");
});`,
);

const breakerGo = V(
  "breaker.go",
  GO`
// ErrOpen is returned while the breaker is open; fn was not called.
var ErrOpen = errors.New("circuit open")

// Breaker stops calling a dependency after Limit failures in a row, then lets
// exactly one probe through every Cooldown until a call succeeds.
// The zero value works: 5 failures, 10s cool-down. Safe for concurrent use.
type Breaker struct {
    Limit    int
    Cooldown time.Duration

    mu       sync.Mutex
    fails    int
    openedAt time.Time
    probing  bool
}

func (b *Breaker) Call(fn func() error) error {
    limit, cool := b.Limit, b.Cooldown
    if limit <= 0 {
        limit = 5
    }
    if cool <= 0 {
        cool = 10 * time.Second
    }

    b.mu.Lock()
    open := b.fails >= limit
    if open && (b.probing || time.Since(b.openedAt) < cool) {
        b.mu.Unlock()
        return ErrOpen
    }
    b.probing = open // cool-down over: this call is the probe
    b.mu.Unlock()

    err := fn()

    b.mu.Lock()
    defer b.mu.Unlock()
    b.probing = false
    if err == nil {
        b.fails = 0
        return nil
    }
    if b.fails++; b.fails >= limit {
        b.openedAt = time.Now()
    }
    return err
}`,
  GO`
var payments = &breaker.Breaker{Limit: 5, Cooldown: 30 * time.Second}

err := payments.Call(func() error { return charge(ctx, order) })
if errors.Is(err, breaker.ErrOpen) {
    http.Error(w, "payments are down, try again shortly", http.StatusServiceUnavailable)
    return
}`,
  GO`
var errDown = errors.New("down")

func fail() error { return errDown }
func ok() error   { return nil }

func TestOpensAfterLimit(t *testing.T) {
    b := &Breaker{Limit: 2, Cooldown: time.Second}
    _ = b.Call(fail)
    _ = b.Call(fail)
    if err := b.Call(ok); !errors.Is(err, ErrOpen) {
        t.Fatalf("got %v, want ErrOpen", err)
    }
}

func TestProbeClosesAfterCooldown(t *testing.T) {
    b := &Breaker{Limit: 1, Cooldown: 20 * time.Millisecond}
    _ = b.Call(fail)
    time.Sleep(30 * time.Millisecond)
    if err := b.Call(ok); err != nil {
        t.Fatalf("probe: %v", err)
    }
    if err := b.Call(ok); err != nil {
        t.Fatalf("after close: %v", err)
    }
}

func TestFailedProbeReopens(t *testing.T) {
    b := &Breaker{Limit: 1, Cooldown: 20 * time.Millisecond}
    _ = b.Call(fail)
    time.Sleep(30 * time.Millisecond)
    _ = b.Call(fail)
    if err := b.Call(ok); !errors.Is(err, ErrOpen) {
        t.Fatalf("got %v, want ErrOpen", err)
    }
}`,
);

const breakerPy = V(
  "breaker.py",
  C`
class CircuitOpen(Exception):
    """Raised while the breaker is open; the function was not called."""

    def __init__(self, retry_in: float):
        super().__init__("circuit open")
        self.retry_in = retry_in


class Breaker:
    """Stop calling a dependency after limit failures in a row, then let one
    probe through every cool_down seconds until a call succeeds. Thread-safe."""

    def __init__(self, limit: int = 5, cool_down: float = 10.0):
        self.limit, self.cool_down = limit, cool_down
        self.fails, self.opened_at, self.probing = 0, 0.0, False
        self.lock = threading.Lock()

    def call(self, fn):
        with self.lock:
            is_open = self.fails >= self.limit
            left = self.cool_down - (time.monotonic() - self.opened_at)
            if is_open and (self.probing or left > 0):
                raise CircuitOpen(max(0.0, left))
            self.probing = is_open  # cool-down over: this call is the probe
        try:
            out = fn()
        except Exception:
            with self.lock:
                self.probing = False
                self.fails += 1
                if self.fails >= self.limit:
                    self.opened_at = time.monotonic()
            raise
        with self.lock:
            self.probing, self.fails = False, 0
        return out`,
  C`
payments = Breaker(limit=5, cool_down=30)

try:
    payments.call(lambda: stripe.Charge.create(**order))
except CircuitOpen as err:
    return retry_later(seconds=err.retry_in)`,
  C`
import time as _time

import pytest


def fail():
    raise ValueError("down")


def ok():
    return "ok"


def test_opens_after_the_limit():
    b = Breaker(limit=2, cool_down=1)
    for _ in range(2):
        with pytest.raises(ValueError):
            b.call(fail)
    with pytest.raises(CircuitOpen):
        b.call(ok)


def test_probe_closes_after_cool_down():
    b = Breaker(limit=1, cool_down=0.02)
    with pytest.raises(ValueError):
        b.call(fail)
    _time.sleep(0.03)
    assert b.call(ok) == "ok"
    assert b.call(ok) == "ok"


def test_failed_probe_reopens():
    b = Breaker(limit=1, cool_down=0.02)
    with pytest.raises(ValueError):
        b.call(fail)
    _time.sleep(0.03)
    with pytest.raises(ValueError):
        b.call(fail)
    with pytest.raises(CircuitOpen):
        b.call(ok)`,
);

// ---------------------------------------------------------------- 9. idempotency

const idemGo = V(
  "idempotency.go",
  GO`
// Memory runs each POST once per Idempotency-Key and replays the first response
// to retries. It lives in this process; with many instances, back it with Redis
// (SET key NX EX) using the same rules.
type Memory struct {
    TTL time.Duration // how long a key is remembered; 24h if zero

    mu sync.Mutex
    m  map[string]*entry
}

type entry struct {
    fingerprint string
    done        bool
    status      int
    header      http.Header
    body        []byte
    expires     time.Time
}

// Middleware: a retry while the first call is still running gets 409, the same
// key with a different body gets 422, and 5xx answers are not remembered, so a
// failed call can be retried for real. Scope keys per user if they come from clients.
func (s *Memory) Middleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        key := r.Header.Get("Idempotency-Key")
        if key == "" || r.Method != http.MethodPost {
            next.ServeHTTP(w, r)
            return
        }
        body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
        if err != nil {
            http.Error(w, "could not read body", http.StatusBadRequest)
            return
        }
        r.Body = io.NopCloser(bytes.NewReader(body))
        sum := sha256.Sum256(append([]byte(r.URL.Path+"\n"), body...))
        fp := hex.EncodeToString(sum[:])

        s.mu.Lock()
        if s.m == nil {
            s.m = map[string]*entry{}
        }
        now := time.Now()
        if e, ok := s.m[key]; ok && now.Before(e.expires) {
            s.mu.Unlock()
            switch {
            case e.fingerprint != fp:
                http.Error(w, "Idempotency-Key was used for a different request", http.StatusUnprocessableEntity)
            case !e.done:
                w.Header().Set("Retry-After", "1")
                http.Error(w, "a request with this Idempotency-Key is still running", http.StatusConflict)
            default:
                for k, v := range e.header {
                    w.Header()[k] = v
                }
                w.Header().Set("Idempotent-Replayed", "true")
                w.WriteHeader(e.status)
                w.Write(e.body)
            }
            return
        }
        ttl := s.TTL
        if ttl <= 0 {
            ttl = 24 * time.Hour
        }
        s.m[key] = &entry{fingerprint: fp, expires: now.Add(ttl)}
        s.sweep(now)
        s.mu.Unlock()

        rec := &recorder{ResponseWriter: w, status: http.StatusOK}
        finished := false
        defer func() {
            s.mu.Lock()
            defer s.mu.Unlock()
            if !finished || rec.status >= 500 {
                delete(s.m, key) // panicked or failed: let a retry run it again
                return
            }
            e := s.m[key]
            e.done, e.status, e.header, e.body = true, rec.status, w.Header().Clone(), rec.body.Bytes()
        }()
        next.ServeHTTP(rec, r)
        finished = true
    })
}

// drop expired keys now and then so the map does not grow forever
func (s *Memory) sweep(now time.Time) {
    if len(s.m)%1024 != 0 {
        return
    }
    for k, e := range s.m {
        if now.After(e.expires) {
            delete(s.m, k)
        }
    }
}

type recorder struct {
    http.ResponseWriter
    status int
    body   bytes.Buffer
}

func (r *recorder) WriteHeader(code int) {
    r.status = code
    r.ResponseWriter.WriteHeader(code)
}

func (r *recorder) Write(b []byte) (int, error) {
    r.body.Write(b)
    return r.ResponseWriter.Write(b)
}`,
  GO`
payments := &idempotency.Memory{TTL: 24 * time.Hour}
mux.Handle("POST /payments", payments.Middleware(payHandler))`,
  GO`
func counting(calls *int, status int) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        *calls++
        w.WriteHeader(status)
        fmt.Fprintf(w, "charge %d", *calls)
    })
}

func do(h http.Handler, key, body string) *httptest.ResponseRecorder {
    req := httptest.NewRequest("POST", "/pay", strings.NewReader(body))
    req.Header.Set("Idempotency-Key", key)
    rec := httptest.NewRecorder()
    h.ServeHTTP(rec, req)
    return rec
}

func TestReplaysSecondCall(t *testing.T) {
    calls := 0
    h := (&Memory{}).Middleware(counting(&calls, 201))
    first := do(h, "key-1", "{}")
    second := do(h, "key-1", "{}")
    if calls != 1 || second.Body.String() != first.Body.String() || second.Code != 201 {
        t.Fatalf("calls=%d first=%q second=%q", calls, first.Body, second.Body)
    }
    if second.Header().Get("Idempotent-Replayed") != "true" {
        t.Fatal("replay not marked")
    }
}

func TestDifferentBodySameKeyIsRejected(t *testing.T) {
    calls := 0
    h := (&Memory{}).Middleware(counting(&calls, 201))
    do(h, "key-1", "{\"amount\":1}")
    if got := do(h, "key-1", "{\"amount\":999}").Code; got != 422 {
        t.Fatalf("got %d, want 422", got)
    }
}

func TestFailuresAreNotRemembered(t *testing.T) {
    calls := 0
    h := (&Memory{}).Middleware(counting(&calls, 503))
    do(h, "key-1", "{}")
    do(h, "key-1", "{}")
    if calls != 2 {
        t.Fatalf("calls=%d, want 2", calls)
    }
}

func TestConcurrentRetryGets409(t *testing.T) {
    release := make(chan struct{})
    started := make(chan struct{})
    slow := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        close(started)
        <-release
        w.WriteHeader(201)
    })
    h := (&Memory{}).Middleware(slow)
    done := make(chan struct{})
    go func() { do(h, "key-1", "{}"); close(done) }()
    <-started
    if got := do(h, "key-1", "{}").Code; got != 409 {
        t.Fatalf("got %d, want 409", got)
    }
    close(release)
    <-done
}`,
);

const idemTs = V(
  "idempotency.ts",
  C`
import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

export interface Saved {
  fingerprint: string;
  done: boolean;
  status?: number;
  headers?: Record<string, string | number | string[]>;
  body?: string;
}

// Where keys live. MemoryStore is for one process; with many, implement this on
// Redis: claim = SET key value NX EX ttl.
export interface IdempotencyStore {
  get(key: string): Promise<Saved | undefined>;
  claim(key: string, value: Saved, ttlSec: number): Promise<boolean>; // false if taken
  set(key: string, value: Saved, ttlSec: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export class MemoryStore implements IdempotencyStore {
  private m = new Map<string, { value: Saved; expires: number }>();
  async get(key: string) {
    const e = this.m.get(key);
    if (e && e.expires < Date.now()) this.m.delete(key);
    return e && e.expires >= Date.now() ? e.value : undefined;
  }
  async claim(key: string, value: Saved, ttlSec: number) {
    if (await this.get(key)) return false;
    this.m.set(key, { value, expires: Date.now() + ttlSec * 1000 });
    return true;
  }
  async set(key: string, value: Saved, ttlSec: number) {
    this.m.set(key, { value, expires: Date.now() + ttlSec * 1000 });
  }
  async delete(key: string) {
    this.m.delete(key);
  }
}

// Runs each POST once per Idempotency-Key and replays the first response to retries.
// A retry while the first is still running gets 409, the same key with a different
// body gets 422, and 5xx answers are not remembered so they can be retried.
// Put it after your body parser (the fingerprint uses req.body).
export function idempotent(store: IdempotencyStore = new MemoryStore(), ttlSec = 86_400) {
  return async (req: IncomingMessage & { body?: unknown }, res: ServerResponse, next: (err?: unknown) => void) => {
    const header = req.headers["idempotency-key"];
    const key = Array.isArray(header) ? header[0] : header;
    if (!key || req.method !== "POST") return next();
    const fingerprint = createHash("sha256").update((req.url ?? "") + "\n" + JSON.stringify(req.body ?? null)).digest("hex");

    const saved = await store.get(key);
    if (saved || !(await store.claim(key, { fingerprint, done: false }, ttlSec))) {
      const s = saved ?? (await store.get(key));
      if (s && s.fingerprint !== fingerprint) return reply(res, 422, "Idempotency-Key was used for a different request");
      if (!s?.done) {
        res.setHeader("Retry-After", "1");
        return reply(res, 409, "a request with this Idempotency-Key is still running");
      }
      for (const [k, v] of Object.entries(s.headers ?? {})) res.setHeader(k, v);
      res.setHeader("Idempotent-Replayed", "true");
      res.statusCode = s.status ?? 200;
      return res.end(s.body);
    }

    // record what the handler sends
    const chunks: Buffer[] = [];
    const write = res.write.bind(res) as (...a: unknown[]) => boolean;
    const end = res.end.bind(res) as (...a: unknown[]) => ServerResponse;
    res.write = ((chunk: unknown, ...rest: unknown[]) => {
      if (chunk) chunks.push(Buffer.from(chunk as string));
      return write(chunk, ...rest);
    }) as typeof res.write;
    res.end = ((chunk?: unknown, ...rest: unknown[]) => {
      if (chunk && typeof chunk !== "function") chunks.push(Buffer.from(chunk as string));
      const body = Buffer.concat(chunks).toString();
      if (res.statusCode >= 500) void store.delete(key);
      else void store.set(key, { fingerprint, done: true, status: res.statusCode, headers: res.getHeaders() as Saved["headers"], body }, ttlSec);
      return end(chunk, ...rest);
    }) as typeof res.end;
    res.on("close", () => {
      if (!res.writableFinished) void store.delete(key); // client or handler gave up: allow a retry
    });
    next();
  };
}

function reply(res: ServerResponse, status: number, message: string) {
  res.statusCode = status;
  res.end(message);
}`,
  C`
app.use(express.json());
app.post("/payments", idempotent(redisStore), payHandler);`,
  C`
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";

async function post(mw: ReturnType<typeof idempotent>, key: string, body: unknown, handler: (res: ServerResponse) => void) {
  const req = Object.assign(new IncomingMessage(new Socket()), { body });
  req.method = "POST";
  req.url = "/pay";
  req.headers = { "idempotency-key": key };
  const res = new ServerResponse(req);
  let out = "";
  const realEnd = res.end.bind(res);
  res.end = ((chunk?: unknown) => {
    if (chunk) out += String(chunk);
    return realEnd();
  }) as typeof res.end;
  await mw(req, res, () => handler(res));
  await new Promise((r) => setTimeout(r, 5));
  return { status: res.statusCode, body: out, replayed: res.getHeader("idempotent-replayed") };
}

test("the handler runs once for the same key", async () => {
  const mw = idempotent();
  let calls = 0;
  const handler = (res: ServerResponse) => {
    calls++;
    res.statusCode = 201;
    res.end("charge " + calls);
  };
  const a = await post(mw, "k1", { amount: 5 }, handler);
  const b = await post(mw, "k1", { amount: 5 }, handler);
  expect(calls).toBe(1);
  expect(b.body).toBe(a.body);
  expect(b.replayed).toBe("true");
});

test("the same key with a different body is refused", async () => {
  const mw = idempotent();
  await post(mw, "k1", { amount: 5 }, (res) => res.end("ok"));
  expect((await post(mw, "k1", { amount: 999 }, (res) => res.end("ok"))).status).toBe(422);
});

test("5xx answers are not remembered", async () => {
  const mw = idempotent();
  let calls = 0;
  const fail = (res: ServerResponse) => {
    calls++;
    res.statusCode = 503;
    res.end("down");
  };
  await post(mw, "k1", {}, fail);
  await post(mw, "k1", {}, fail);
  expect(calls).toBe(2);
});

test("a retry while the first is running gets 409", async () => {
  const mw = idempotent();
  await post(mw, "k1", {}, () => {}); // never finishes
  expect((await post(mw, "k1", {}, (res) => res.end("ok"))).status).toBe(409);
});`,
);

const idemPy = V(
  "idempotency.py",
  C`
class InProgress(Exception):
    """A request with this key is still running: answer 409 and ask to retry."""


class KeyReused(Exception):
    """The key was used for a different request: answer 422."""


class Idempotency:
    """Run each request once per Idempotency-Key and replay the first result.

    In-memory and thread-safe, for one process. With many processes keep the same
    rules on Redis (SET key NX EX ttl). Results with status >= 500 are not kept, so
    a failed call can be retried for real.
    """

    def __init__(self, ttl: float = 86400):
        self.ttl = ttl
        self.lock = threading.Lock()
        self.entries = {}  # key -> [fingerprint, done, result, expires]

    def run(self, key: str, fingerprint: str, fn):
        """Return (result, replayed). fn() must return an object with .status_code."""
        now = time.monotonic()
        with self.lock:
            e = self.entries.get(key)
            if e and e[3] > now:
                if e[0] != fingerprint:
                    raise KeyReused(key)
                if not e[1]:
                    raise InProgress(key)
                return e[2], True
            self.entries[key] = [fingerprint, False, None, now + self.ttl]
        try:
            result = fn()
        except BaseException:
            with self.lock:
                self.entries.pop(key, None)  # failed: let a retry run it again
            raise
        with self.lock:
            if getattr(result, "status_code", 200) >= 500:
                self.entries.pop(key, None)
            else:
                self.entries[key] = [fingerprint, True, result, now + self.ttl]
        return result, False


def fingerprint(path: str, body: bytes) -> str:
    return hashlib.sha256(path.encode() + b"\n" + body).hexdigest()`,
  C`
idem = Idempotency()

@app.post("/payments")
def pay():
    key = request.headers.get("Idempotency-Key")
    if not key:
        return charge()
    try:
        resp, _ = idem.run(f"{current_user.id}:{key}", fingerprint(request.path, request.get_data()), charge)
    except InProgress:
        return "still running, retry shortly", 409, {"Retry-After": "1"}
    except KeyReused:
        return "Idempotency-Key was used for a different request", 422
    return resp`,
  C`
import threading as _threading


class Resp:
    def __init__(self, status_code, body):
        self.status_code, self.body = status_code, body


def test_handler_runs_once():
    idem, calls = Idempotency(), []

    def charge():
        calls.append(1)
        return Resp(201, f"charge {len(calls)}")

    first, replayed1 = idem.run("k1", "fp", charge)
    second, replayed2 = idem.run("k1", "fp", charge)
    assert len(calls) == 1 and second.body == first.body
    assert (replayed1, replayed2) == (False, True)


def test_key_reused_for_another_request():
    idem = Idempotency()
    idem.run("k1", "fp-a", lambda: Resp(201, "ok"))
    with pytest.raises(KeyReused):
        idem.run("k1", "fp-b", lambda: Resp(201, "ok"))


def test_failures_are_not_remembered():
    idem, calls = Idempotency(), []

    def down():
        calls.append(1)
        return Resp(503, "down")

    idem.run("k1", "fp", down)
    idem.run("k1", "fp", down)
    assert len(calls) == 2


def test_concurrent_retry_is_in_progress():
    idem = Idempotency()
    started, release = _threading.Event(), _threading.Event()

    def slow():
        started.set()
        release.wait(2)
        return Resp(201, "ok")

    t = _threading.Thread(target=lambda: idem.run("k1", "fp", slow))
    t.start()
    started.wait(2)
    with pytest.raises(InProgress):
        idem.run("k1", "fp", slow)
    release.set()
    t.join()`,
);

// ---------------------------------------------------------------- 10. log redaction

const redactGo = V(
  "redact.go",
  GO`
const mask = "[REDACTED]"

// Keys are matched as substrings, case-insensitively: "X-Auth-Token" and "user_email" count.
var defaultKeys = []string{"password", "passwd", "secret", "token", "authorization", "cookie", "api_key", "apikey", "email", "ssn"}

var (
    jwtRe   = regexp.MustCompile("eyJ[\\w-]+\\.[\\w-]+\\.[\\w-]+")
    linkRe  = regexp.MustCompile("(?i)(/(?:reset|verify|magic|invite|confirm)[\\w-]*/)[\\w-]{16,}")
    queryRe = regexp.MustCompile("(?i)([?&](?:token|code|key|sig|signature)=)[^&\\s#]+")
    emailRe = regexp.MustCompile("[\\w.+-]+@[\\w-]+\\.[\\w.-]+")
    cardRe  = regexp.MustCompile("\\b\\d(?:[ -]?\\d){12,18}\\b")
)

// Handler wraps any slog.Handler and masks values before they reach it.
type Handler struct {
    next slog.Handler
    keys []string
}

type Option func(*Handler)

// WithKeys adds attribute names to mask, on top of the defaults.
func WithKeys(keys ...string) Option {
    return func(h *Handler) {
        for _, k := range keys {
            h.keys = append(h.keys, strings.ToLower(k))
        }
    }
}

func NewHandler(next slog.Handler, opts ...Option) *Handler {
    h := &Handler{next: next, keys: append([]string(nil), defaultKeys...)}
    for _, o := range opts {
        o(h)
    }
    return h
}

func (h *Handler) Enabled(ctx context.Context, l slog.Level) bool { return h.next.Enabled(ctx, l) }

func (h *Handler) Handle(ctx context.Context, r slog.Record) error {
    out := slog.NewRecord(r.Time, r.Level, String(r.Message), r.PC)
    r.Attrs(func(a slog.Attr) bool {
        out.AddAttrs(h.clean(a))
        return true
    })
    return h.next.Handle(ctx, out)
}

func (h *Handler) WithAttrs(attrs []slog.Attr) slog.Handler {
    clean := make([]slog.Attr, len(attrs))
    for i, a := range attrs {
        clean[i] = h.clean(a)
    }
    return &Handler{next: h.next.WithAttrs(clean), keys: h.keys}
}

func (h *Handler) WithGroup(name string) slog.Handler {
    return &Handler{next: h.next.WithGroup(name), keys: h.keys}
}

func (h *Handler) clean(a slog.Attr) slog.Attr {
    v := a.Value.Resolve()
    if h.sensitive(a.Key) {
        return slog.String(a.Key, mask)
    }
    switch v.Kind() {
    case slog.KindGroup:
        g := v.Group()
        out := make([]slog.Attr, len(g))
        for i, x := range g {
            out[i] = h.clean(x)
        }
        return slog.Attr{Key: a.Key, Value: slog.GroupValue(out...)}
    case slog.KindString:
        return slog.String(a.Key, String(v.String()))
    case slog.KindAny:
        if err, ok := v.Any().(error); ok {
            return slog.String(a.Key, String(err.Error()))
        }
    }
    return slog.Attr{Key: a.Key, Value: v}
}

func (h *Handler) sensitive(key string) bool {
    k := strings.ToLower(key)
    for _, s := range h.keys {
        if strings.Contains(k, s) {
            return true
        }
    }
    return false
}

// String masks secrets by shape: JWTs, reset links, token query params, emails, card numbers.
func String(s string) string {
    s = jwtRe.ReplaceAllString(s, mask)
    s = linkRe.ReplaceAllString(s, "$1"+mask)
    s = queryRe.ReplaceAllString(s, "$1"+mask)
    s = emailRe.ReplaceAllString(s, mask)
    return cardRe.ReplaceAllStringFunc(s, func(m string) string {
        if luhn(m) {
            return mask
        }
        return m // an order id, not a card
    })
}

func luhn(s string) bool {
    sum, double := 0, false
    for i := len(s) - 1; i >= 0; i-- {
        if s[i] == ' ' || s[i] == '-' {
            continue
        }
        d := int(s[i] - '0')
        if double {
            if d *= 2; d > 9 {
                d -= 9
            }
        }
        sum += d
        double = !double
    }
    return sum%10 == 0
}`,
  GO`
h := redact.NewHandler(slog.NewJSONHandler(os.Stdout, nil), redact.WithKeys("iban"))
slog.SetDefault(slog.New(h))

slog.Info("login", "email", "alice@example.com", "path", "/auth/reset/"+rawToken)
// {"msg":"login","email":"[REDACTED]","path":"/auth/reset/[REDACTED]"}`,
  GO`
func logLine(args ...any) string {
    var buf bytes.Buffer
    slog.New(NewHandler(slog.NewJSONHandler(&buf, nil), WithKeys("iban"))).Info("msg", args...)
    return buf.String()
}

func TestMasksByKey(t *testing.T) {
    out := logLine("password", "hunter2", "X-Auth-Token", "abc", "iban", "DE89", "user", "alice")
    if strings.Contains(out, "hunter2") || strings.Contains(out, "abc") || strings.Contains(out, "DE89") {
        t.Fatal(out)
    }
    if !strings.Contains(out, "alice") {
        t.Fatal("masked too much: " + out)
    }
}

func TestMasksByShape(t *testing.T) {
    out := logLine("note", "eyJhbGciOi.eyJzdWIi.sig", "path", "/auth/reset/abcdefghijklmnop1234", "card", "4242 4242 4242 4242")
    for _, leak := range []string{"eyJ", "abcdefghijklmnop", "4242"} {
        if strings.Contains(out, leak) {
            t.Fatal("leaked " + leak + ": " + out)
        }
    }
    if !strings.Contains(out, "/auth/reset/") {
        t.Fatal("path lost: " + out)
    }
}

func TestKeepsOrderIDs(t *testing.T) {
    if out := logLine("order", "1234567890123"); !strings.Contains(out, "1234567890123") {
        t.Fatal(out)
    }
}

func TestGroupsAndWith(t *testing.T) {
    var buf bytes.Buffer
    l := slog.New(NewHandler(slog.NewJSONHandler(&buf, nil))).With("api_key", "k1")
    l.Info("hi", slog.Group("user", "email", "a@b.co", "id", 7), "err", errors.New("bad token eyJa.eyJb.c"))
    out := buf.String()
    if strings.Contains(out, "k1") || strings.Contains(out, "a@b.co") || strings.Contains(out, "eyJa") {
        t.Fatal(out)
    }
}`,
);

const redactTs = V(
  "redact.ts",
  C`
const MASK = "[REDACTED]";

// Keys are matched anywhere in the name, case-insensitively: "x-auth-token" and "userEmail" count.
const KEYS = /pass(word|wd)?|secret|token|authorization|cookie|api[-_]?key|email|ssn/i;

const SHAPES: [RegExp, string][] = [
  [/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, MASK],
  [/(\/(?:reset|verify|magic|invite|confirm)[\w-]*\/)[\w-]{16,}/gi, "$1" + MASK],
  [/([?&](?:token|code|key|sig|signature)=)[^&\s#]+/gi, "$1" + MASK],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, MASK],
];
const CARD = /\b\d(?:[ -]?\d){12,18}\b/g;

/** Masks secrets by shape: JWTs, reset links, token query params, emails, card numbers. */
export function redactString(s: string): string {
  for (const [re, to] of SHAPES) s = s.replace(re, to);
  return s.replace(CARD, (m) => (luhn(m) ? MASK : m));
}

/** A masked deep copy. Pass extra keys to mask, e.g. redact(obj, /iban|dob/i). */
export function redact<T>(value: T, extraKeys?: RegExp): T {
  const seen = new WeakSet<object>();
  const sensitive = (k: string) => KEYS.test(k) || (extraKeys ? extraKeys.test(k) : false);
  const walk = (v: unknown, key: string): unknown => {
    if (key && sensitive(key)) return MASK;
    if (typeof v === "string") return redactString(v);
    if (v instanceof Error) return { name: v.name, message: redactString(v.message) };
    if (!v || typeof v !== "object" || v instanceof Date) return v;
    if (seen.has(v)) return "[Circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map((x) => walk(x, ""));
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
  };
  return walk(value, "") as T;
}

function luhn(s: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === " " || s[i] === "-") continue;
    let d = s.charCodeAt(i) - 48;
    if (double && (d *= 2) > 9) d -= 9;
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}`,
  C`
logger.info(redact({ email: "alice@example.com", path: "/auth/reset/" + token }));
// { email: "[REDACTED]", path: "/auth/reset/[REDACTED]" }`,
  C`
test("masks by key, including nested and extra keys", () => {
  const out = redact({ password: "hunter2", headers: { "X-Auth-Token": "abc" }, iban: "DE89", user: "alice" }, /iban/i);
  expect(out).toEqual({ password: "[REDACTED]", headers: { "X-Auth-Token": "[REDACTED]" }, iban: "[REDACTED]", user: "alice" });
});

test("masks by shape", () => {
  expect(redact({ note: "eyJhbGciOi.eyJzdWIi.sig" })).toEqual({ note: "[REDACTED]" });
  expect(redactString("/auth/reset/abcdefghijklmnop1234")).toBe("/auth/reset/[REDACTED]");
  expect(redactString("card 4242 4242 4242 4242")).toBe("card [REDACTED]");
  expect(redactString("order 1234567890123")).toBe("order 1234567890123");
});

test("survives cycles and errors", () => {
  const a: Record<string, unknown> = { msg: "hi" };
  a.self = a;
  expect(redact(a)).toEqual({ msg: "hi", self: "[Circular]" });
  expect(redact({ e: new Error("for a@b.co") })).toEqual({ e: { name: "Error", message: "for [REDACTED]" } });
});`,
);

const redactPy = V(
  "redact.py",
  C`
MASK = "[REDACTED]"

# Keys are matched anywhere in the name, case-insensitively: "X-Auth-Token" and "user_email" count.
KEYS = re.compile(r"pass(word|wd)?|secret|token|authorization|cookie|api[-_]?key|email|ssn", re.I)

SHAPES = [
    (re.compile(r"eyJ[\w-]+\.[\w-]+\.[\w-]+"), MASK),
    (re.compile(r"(/(?:reset|verify|magic|invite|confirm)[\w-]*/)[\w-]{16,}", re.I), r"\1" + MASK),
    (re.compile(r"([?&](?:token|code|key|sig|signature)=)[^&\s#]+", re.I), r"\1" + MASK),
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"), MASK),
]
CARD = re.compile(r"\b\d(?:[ -]?\d){12,18}\b")


def redact_string(s: str) -> str:
    """Masks secrets by shape: JWTs, reset links, token query params, emails, card numbers."""
    for pattern, to in SHAPES:
        s = pattern.sub(to, s)
    return CARD.sub(lambda m: MASK if _luhn(m.group()) else m.group(), s)


def redact(value, extra_keys=None, _key="", _seen=None):
    """A masked deep copy. extra_keys: a regex of more names to mask, e.g. re.compile("iban")."""
    seen = _seen if _seen is not None else set()
    if _key and (KEYS.search(_key) or (extra_keys and extra_keys.search(_key))):
        return MASK
    if isinstance(value, str):
        return redact_string(value)
    if isinstance(value, BaseException):
        return {"type": type(value).__name__, "message": redact_string(str(value))}
    if isinstance(value, (dict, list, tuple)):
        if id(value) in seen:
            return "[Circular]"
        seen.add(id(value))
        if isinstance(value, dict):
            return {k: redact(v, extra_keys, str(k), seen) for k, v in value.items()}
        return [redact(v, extra_keys, "", seen) for v in value]
    return value


class RedactFilter(logging.Filter):
    """Add to a handler: every message and dict argument is masked before it is written."""

    def filter(self, record):
        record.msg = redact_string(record.getMessage())
        record.args = None
        return True


def _luhn(s: str) -> bool:
    digits = [int(c) for c in s if c.isdigit()][::-1]
    total = sum(d if i % 2 == 0 else (d * 2 - 9 if d * 2 > 9 else d * 2) for i, d in enumerate(digits))
    return total % 10 == 0`,
  C`
handler.addFilter(RedactFilter())           # masks every message by shape
log.info("login %s", redact({"email": "alice@example.com", "path": "/auth/reset/" + token}))`,
  C`
def test_masks_by_key():
    out = redact({"password": "hunter2", "headers": {"X-Auth-Token": "abc"}, "iban": "DE89", "user": "alice"}, re.compile("iban"))
    assert out == {"password": MASK, "headers": {"X-Auth-Token": MASK}, "iban": MASK, "user": "alice"}


def test_masks_by_shape():
    assert redact({"note": "eyJhbGciOi.eyJzdWIi.sig"}) == {"note": MASK}
    assert redact_string("/auth/reset/abcdefghijklmnop1234") == "/auth/reset/" + MASK
    assert redact_string("card 4242 4242 4242 4242") == "card " + MASK
    assert redact_string("order 1234567890123") == "order 1234567890123"


def test_cycles():
    a = {"msg": "hi"}
    a["self"] = a
    assert redact(a) == {"msg": "hi", "self": "[Circular]"}


def test_filter_masks_log_records():
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.addFilter(RedactFilter())
    log = logging.getLogger("redact-test")
    log.addHandler(handler)
    log.warning("reset for %s", "bob@example.com")
    assert "bob@" not in stream.getvalue() and MASK in stream.getvalue()`,
);

// ---------------------------------------------------------------- 11. request id

const ridTs = V(
  "request-id.ts",
  C`
import type { IncomingMessage, ServerResponse } from "node:http";

const store = new AsyncLocalStorage<string>();

// Letters, digits, dot, dash, underscore; 8 to 64 long. Anything else is replaced, so ids can't inject into logs.
const VALID = /^[\w.-]{8,64}$/;

/** Express / Connect / node:http middleware. */
export function requestId(req: IncomingMessage, res: ServerResponse, next: () => void): void {
  const incoming = req.headers["x-request-id"];
  const id = typeof incoming === "string" && VALID.test(incoming) ? incoming : randomUUID();
  res.setHeader("x-request-id", id);
  store.run(id, next);
}

/** The id of the request being handled, from anywhere below the middleware (across awaits). */
export const currentRequestId = (): string | undefined => store.getStore();

/** Run work (a job, a queue message) under an id of your own. */
export const withRequestId = <T>(id: string, fn: () => T): T => store.run(id, fn);`,
  C`
app.use(requestId);

log.info({ rid: currentRequestId() }, "charged card");`,
  C`
function run(header?: string) {
  const headers: Record<string, string> = {};
  const req = { headers: header ? { "x-request-id": header } : {} } as any;
  const res = { setHeader: (k: string, v: string) => (headers[k] = v) } as any;
  let seen: string | undefined;
  requestId(req, res, () => {
    seen = currentRequestId();
  });
  return { sent: headers["x-request-id"], seen };
}

test("keeps a sane incoming id", () => {
  expect(run("abc-12345678")).toEqual({ sent: "abc-12345678", seen: "abc-12345678" });
});

test("replaces a hostile incoming id", () => {
  const { sent, seen } = run("<script>\\nfake log line");
  expect(sent).toMatch(/^[0-9a-f-]{36}$/);
  expect(seen).toBe(sent);
});

test("survives awaits", async () => {
  const got = await withRequestId("job-00000001", async () => {
    await new Promise((r) => setTimeout(r, 1));
    return currentRequestId();
  });
  expect(got).toBe("job-00000001");
});`,
);

const ridGo = V(
  "requestid.go",
  GO`
const Header = "X-Request-ID"

type ctxKey struct{}

// Letters, digits, dot, dash, underscore; 8 to 64 long. Anything else is replaced, so ids can't inject into logs.
var validID = regexp.MustCompile("^[A-Za-z0-9._-]{8,64}$")

// Middleware reuses a sane incoming X-Request-ID or makes one, sets it on the response, and puts it in the context.
func Middleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        id := r.Header.Get(Header)
        if !validID.MatchString(id) {
            id = newID()
        }
        w.Header().Set(Header, id)
        next.ServeHTTP(w, r.WithContext(With(r.Context(), id)))
    })
}

// With returns ctx carrying id: for jobs and queue messages that don't start with a request.
func With(ctx context.Context, id string) context.Context {
    return context.WithValue(ctx, ctxKey{}, id)
}

// FromContext returns the id, or "" outside a request.
func FromContext(ctx context.Context) string {
    id, _ := ctx.Value(ctxKey{}).(string)
    return id
}

func newID() string {
    b := make([]byte, 16)
    _, _ = rand.Read(b)
    return hex.EncodeToString(b)
}`,
  GO`
http.ListenAndServe(":8080", requestid.Middleware(router))

slog.InfoContext(ctx, "charged card", "rid", requestid.FromContext(ctx))`,
  GO`
func serve(incoming string) (sent, seen string) {
    h := Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        seen = FromContext(r.Context())
    }))
    req := httptest.NewRequest("GET", "/", nil)
    if incoming != "" {
        req.Header.Set(Header, incoming)
    }
    rec := httptest.NewRecorder()
    h.ServeHTTP(rec, req)
    return rec.Header().Get(Header), seen
}

func TestKeepsSaneID(t *testing.T) {
    if sent, seen := serve("abc-12345678"); sent != "abc-12345678" || seen != sent {
        t.Fatalf("sent=%q seen=%q", sent, seen)
    }
}

func TestReplacesHostileID(t *testing.T) {
    sent, seen := serve("<script>")
    if sent == "<script>" || len(sent) != 32 || seen != sent {
        t.Fatalf("sent=%q seen=%q", sent, seen)
    }
}

func TestMakesOneWhenMissing(t *testing.T) {
    a, _ := serve("")
    b, _ := serve("")
    if a == "" || a == b {
        t.Fatalf("a=%q b=%q", a, b)
    }
}`,
);

const ridPy = V(
  "request_id.py",
  C`
HEADER = "X-Request-ID"
request_id: ContextVar[str] = ContextVar("request_id", default="")

# Letters, digits, dot, dash, underscore; 8 to 64 long. Anything else is replaced, so ids can't inject into logs.
VALID = re.compile(r"[A-Za-z0-9._-]{8,64}")


def pick_id(incoming) -> str:
    return incoming if incoming and VALID.fullmatch(incoming) else uuid.uuid4().hex


class RequestIdMiddleware:
    """WSGI middleware (Flask, Django, any WSGI app): app.wsgi_app = RequestIdMiddleware(app.wsgi_app)."""

    def __init__(self, app):
        self.app = app

    def __call__(self, environ, start_response):
        rid = pick_id(environ.get("HTTP_X_REQUEST_ID"))
        request_id.set(rid)
        environ["request_id"] = rid

        def start(status, headers, exc_info=None):
            headers = [(k, v) for k, v in headers if k.lower() != HEADER.lower()]
            return start_response(status, headers + [(HEADER, rid)], exc_info)

        return self.app(environ, start)


class RequestIdFilter(logging.Filter):
    """Add to a handler and every record gets record.rid."""

    def filter(self, record):
        record.rid = request_id.get()
        return True`,
  C`
app.wsgi_app = RequestIdMiddleware(app.wsgi_app)
handler.addFilter(RequestIdFilter())  # then use %(rid)s in your format

log.info("charged card")  # ... rid=4f1c...`,
  C`
def call(incoming=None):
    seen = {}

    def app(environ, start_response):
        seen["rid"] = request_id.get()
        start_response("200 OK", [])
        return [b"ok"]

    sent = {}
    env = {"HTTP_X_REQUEST_ID": incoming} if incoming else {}
    RequestIdMiddleware(app)(env, lambda status, headers, exc=None: sent.update(headers))
    return sent[HEADER], seen["rid"]


def test_keeps_sane_id():
    assert call("abc-12345678") == ("abc-12345678", "abc-12345678")


def test_replaces_hostile_id():
    sent, seen = call("<script>")
    assert sent != "<script>" and len(sent) == 32 and seen == sent


def test_filter_adds_rid():
    request_id.set("job-00000001")
    record = logging.LogRecord("t", logging.INFO, "", 0, "hi", None, None)
    RequestIdFilter().filter(record)
    assert record.rid == "job-00000001"`,
);

// ---------------------------------------------------------------- 12. structured logger

const logGo = V(
  "logger.go",
  GO`
// New logs JSON to stdout when env is "production", readable text otherwise.
// level is debug, info, warn or error; anything else means info.
func New(env, level string) *slog.Logger {
    return NewTo(os.Stdout, env, level)
}

// NewTo is New with a writer of your choice (a file, a buffer in tests).
func NewTo(w io.Writer, env, level string) *slog.Logger {
    var lv slog.Level
    if lv.UnmarshalText([]byte(level)) != nil {
        lv = slog.LevelInfo
    }
    opts := &slog.HandlerOptions{Level: lv, AddSource: lv == slog.LevelDebug}
    if env == "production" {
        return slog.New(slog.NewJSONHandler(w, opts))
    }
    return slog.New(slog.NewTextHandler(w, opts))
}`,
  GO`
log := logger.New(os.Getenv("APP_ENV"), os.Getenv("LOG_LEVEL"))
slog.SetDefault(log)
log.Info("server started", "port", 8080)`,
  GO`
func TestProductionIsOneJSONObjectPerLine(t *testing.T) {
    var buf bytes.Buffer
    NewTo(&buf, "production", "info").Info("hi", "port", 8080)
    var line map[string]any
    if err := json.Unmarshal(buf.Bytes(), &line); err != nil || line["msg"] != "hi" || line["port"] != 8080.0 {
        t.Fatalf("%v %q", err, buf.String())
    }
}

func TestLevelFiltersAndBadLevelMeansInfo(t *testing.T) {
    var buf bytes.Buffer
    l := NewTo(&buf, "development", "loud")
    l.Debug("hidden")
    l.Info("shown")
    if strings.Contains(buf.String(), "hidden") || !strings.Contains(buf.String(), "shown") {
        t.Fatal(buf.String())
    }
}`,
);

const logTs = V(
  "logger.ts",
  C`
export type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

export interface Logger {
  debug(msg: string, fields?: Fields): void;
  info(msg: string, fields?: Fields): void;
  warn(msg: string, fields?: Fields): void;
  error(msg: string, fields?: Fields): void;
  /** A logger that adds these fields to every line. */
  child(fields: Fields): Logger;
}

export interface LoggerOptions {
  env?: string;
  level?: string;
  out?: { write(line: string): unknown };
}

const RANK: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

/** JSON lines in production, readable text otherwise. No dependencies. */
export function createLogger({ env = process.env.APP_ENV, level = process.env.LOG_LEVEL, out = process.stdout }: LoggerOptions = {}, base: Fields = {}): Logger {
  const min = RANK[(level ?? "").toLowerCase() as Level] ?? RANK.info; // unknown level: info
  const json = env === "production";
  const write = (lv: Level, msg: string, fields: Fields = {}) => {
    if (RANK[lv] < min) return;
    const all: Fields = { ...base, ...fields };
    for (const k in all) if (all[k] instanceof Error) all[k] = errorFields(all[k] as Error);
    if (json) {
      out.write(JSON.stringify({ time: new Date().toISOString(), level: lv, msg, ...all }) + "\n");
    } else {
      const kv = Object.entries(all).map(([k, v]) => k + "=" + (typeof v === "string" ? v : JSON.stringify(v)));
      out.write([new Date().toTimeString().slice(0, 8), lv.toUpperCase().padEnd(5), msg, ...kv].join(" ") + "\n");
    }
  };
  return {
    debug: (m, f) => write("debug", m, f),
    info: (m, f) => write("info", m, f),
    warn: (m, f) => write("warn", m, f),
    error: (m, f) => write("error", m, f),
    child: (f) => createLogger({ env, level, out }, { ...base, ...f }),
  };
}

const errorFields = (e: Error) => ({ name: e.name, message: e.message, stack: e.stack?.split("\n").slice(0, 6).join("\n") });`,
  C`
const log = createLogger();
log.info("server started", { port: 8080 });

const reqLog = log.child({ rid: currentRequestId() });
reqLog.error("charge failed", { err });`,
  C`
function capture(env: string, level = "info") {
  const lines: string[] = [];
  return { lines, log: createLogger({ env, level, out: { write: (l: string) => lines.push(l) } }) };
}

test("production logs are one JSON object per line", () => {
  const { lines, log } = capture("production");
  log.child({ rid: "r1" }).info("hi", { port: 8080, err: new Error("boom") });
  const line = JSON.parse(lines[0]);
  expect(line.msg).toBe("hi");
  expect(line.rid).toBe("r1");
  expect(line.err.message).toBe("boom");
  expect(lines[0].endsWith("\n")).toBe(true);
});

test("level filters, and an unknown level means info", () => {
  const { lines, log } = capture("development", "loud");
  log.debug("hidden");
  log.info("shown", { port: 8080 });
  expect(lines.length).toBe(1);
  expect(lines[0]).toContain("INFO  shown port=8080");
});`,
);

const logPy = V(
  "logging_setup.py",
  C`
_STANDARD = set(vars(logging.LogRecord("", 0, "", 0, "", None, None))) | {"message", "asctime"}


class JsonFormatter(logging.Formatter):
    """One JSON object per line, with anything passed in extra={...} as fields."""

    def format(self, record):
        line = {
            "time": datetime.fromtimestamp(record.created, timezone.utc).isoformat(),
            "level": record.levelname.lower(),
            "logger": record.name,
            "msg": record.getMessage(),
        }
        line.update({k: v for k, v in vars(record).items() if k not in _STANDARD})
        if record.exc_info:
            line["exc"] = self.formatException(record.exc_info)
        return json.dumps(line, default=str)


def setup_logging(env: str = "development", level: str = "INFO", stream=None) -> None:
    """JSON in production, readable text otherwise. An unknown level means INFO."""
    lv = logging.getLevelName(str(level).upper())
    handler = logging.StreamHandler(stream)
    if env == "production":
        handler.setFormatter(JsonFormatter())
    else:
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)-5s %(name)s: %(message)s", "%H:%M:%S"))
    logging.basicConfig(level=lv if isinstance(lv, int) else logging.INFO, handlers=[handler], force=True)`,
  C`
setup_logging(os.environ.get("APP_ENV", "development"), os.environ.get("LOG_LEVEL", "INFO"))
logging.getLogger(__name__).info("server started", extra={"port": 8080})`,
  C`
def test_production_is_one_json_object_per_line():
    out = io.StringIO()
    setup_logging("production", stream=out)
    logging.getLogger("t").info("hi", extra={"port": 8080})
    line = json.loads(out.getvalue())
    assert line["msg"] == "hi" and line["port"] == 8080 and line["level"] == "info"


def test_unknown_level_means_info():
    out = io.StringIO()
    setup_logging("development", "loud", stream=out)
    logging.getLogger("t").debug("hidden")
    logging.getLogger("t").info("shown")
    assert "hidden" not in out.getvalue() and "shown" in out.getvalue()`,
);

// ---------------------------------------------------------------- the catalogue

// ---------------------------------------------------------------- 13. webhook receiver (a whole folder)

const hookTs = {
  ...V(
    "src/index.ts",
    C`
import type { IncomingMessage, ServerResponse } from "node:http";
import { ReplayCache } from "./replay";
import { sign, verify } from "./verify";

// How far a timestamp may drift from now. Older requests are treated as replays.
const TOLERANCE_SEC = 300;

export class WebhookError extends Error {
  name = "WebhookError";
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Framework-free: call check() with the headers and the raw body from anywhere (Express, Next, Hono, Lambda). */
export class Verifier {
  private seen = new ReplayCache(TOLERANCE_SEC);
  constructor(private secret: string, private now: () => number = () => Date.now() / 1000) {
    if (!secret) throw new Error("webhook secret is empty");
  }

  check(timestamp: string | undefined, signature: string | undefined, rawBody: Buffer | string): void {
    const ts = Number(timestamp);
    const sig = String(signature ?? "").replace(/^sha256=/, "").toLowerCase();
    if (!Number.isInteger(ts) || !sig) throw new WebhookError(400, "missing timestamp or signature");
    if (!verify(this.secret, ts, rawBody, sig)) throw new WebhookError(401, "bad signature");
    if (Math.abs(this.now() - ts) > TOLERANCE_SEC) throw new WebhookError(401, "timestamp outside the window");
    if (this.seen.check(sig, this.now())) throw new WebhookError(409, "already delivered");
  }
}

type Req = IncomingMessage & { rawBody?: Buffer };

/** Express / Connect middleware. Needs req.rawBody (see the usage). */
export function webhooks(secret: string) {
  const v = new Verifier(secret);
  return (req: Req, res: ServerResponse, next: () => void) => {
    try {
      if (!req.rawBody) throw new WebhookError(500, "rawBody missing: keep the raw bytes when parsing JSON");
      v.check(req.headers["x-timestamp"] as string, req.headers["x-signature"] as string, req.rawBody);
    } catch (e) {
      const err = e as WebhookError;
      res.statusCode = err.status ?? 400;
      res.end(err.message);
      return;
    }
    next();
  };
}

export { sign, verify };`,
    C`
const app = express();
app.use(express.json({ verify: (req, _res, buf) => ((req as any).rawBody = buf) }));
app.post("/hooks/billing", webhooks(process.env.HOOK_SECRET!), handleEvent);

// sending your own: headers { "x-timestamp": ts, "x-signature": sign(secret, ts, body) }`,
    C`
const SECRET = "s3cret";
const now = () => 1_700_000_000;

test("accepts a fresh, correctly signed body once", () => {
  const v = new Verifier(SECRET, now);
  const sig = sign(SECRET, now(), "{}");
  expect(() => v.check(String(now()), sig, "{}")).not.toThrow();
  expect(() => v.check(String(now()), sig, "{}")).toThrow("already delivered");
});

test("rejects a tampered body, a wrong secret and a stale timestamp", () => {
  const v = new Verifier(SECRET, now);
  expect(() => v.check(String(now()), sign(SECRET, now(), "{}"), "{ }")).toThrow("bad signature");
  expect(() => v.check(String(now()), sign("other", now(), "{}"), "{}")).toThrow("bad signature");
  const old = now() - 3600;
  expect(() => v.check(String(old), sign(SECRET, old, "{}"), "{}")).toThrow("outside the window");
});

test("rejects missing headers and accepts a sha256= prefix", () => {
  const v = new Verifier(SECRET, now);
  expect(() => v.check(undefined, "abc", "{}")).toThrow("missing");
  expect(() => v.check(String(now()), "sha256=" + sign(SECRET, now(), "x"), "x")).not.toThrow();
});`,
  ),
  files: [
    {
      path: "src/verify.ts",
      code: C`
import { createHmac, timingSafeEqual } from "node:crypto";

/** hex HMAC-SHA256 of "<timestamp>.<body>": use it to send your own webhooks too. */
export function sign(secret: string, ts: number, body: Buffer | string): string {
  return createHmac("sha256", secret).update(ts + ".").update(body).digest("hex");
}

export function verify(secret: string, ts: number, body: Buffer | string, sig: string): boolean {
  const a = Buffer.from(sign(secret, ts, body));
  const b = Buffer.from(sig);
  // same length first: timingSafeEqual throws on different sizes
  return a.length === b.length && timingSafeEqual(a, b);
}`,
    },
    {
      path: "src/replay.ts",
      code: C`
// Remembers signatures just long enough to matter: anything older is refused by the time check anyway.
export class ReplayCache {
  private seen = new Map<string, number>();
  constructor(private ttlSec: number) {}

  /** true if sig was seen in the last ttlSec seconds */
  check(sig: string, now: number): boolean {
    for (const [k, t] of this.seen) {
      if (now - t <= this.ttlSec) break; // Map keeps insertion order: the rest are newer
      this.seen.delete(k);
    }
    if (this.seen.has(sig)) return true;
    this.seen.set(sig, now);
    return false;
  }
}`,
    },
    {
      path: "README.md",
      code: C`
# Webhook receiver

Verifies that a webhook really came from the sender.

- HMAC-SHA256 over "<timestamp>.<raw body>", compared in constant time.
- Timestamps outside the window are refused, and each signature works once.
- Headers: X-Timestamp (unix seconds) and X-Signature (hex, optional "sha256=" prefix).

Give it the raw body bytes, not parsed-and-reserialised JSON.`,
    },
  ],
};

const hookGo = {
  ...V(
    "webhook.go",
    GO`
// How far a timestamp may drift from now. Older requests are treated as replays.
const tolerance = 5 * time.Minute

// MaxBody caps how much of a request is read before the signature is checked.
const MaxBody = 1 << 20

var (
    ErrMissing   = errors.New("webhook: missing timestamp or signature")
    ErrSignature = errors.New("webhook: bad signature")
    ErrStale     = errors.New("webhook: timestamp outside the window")
    ErrReplayed  = errors.New("webhook: already delivered")
)

// Verifier checks signatures and remembers them. Safe for concurrent use.
type Verifier struct {
    secret []byte
    seen   *replayCache
    now    func() time.Time
}

func NewVerifier(secret []byte) *Verifier {
    if len(secret) == 0 {
        panic("webhook: secret is empty")
    }
    return &Verifier{secret: secret, seen: newReplayCache(tolerance), now: time.Now}
}

// Check is framework-free: pass the two headers and the raw body.
func (v *Verifier) Check(timestamp, signature string, body []byte) error {
    ts, err := strconv.ParseInt(timestamp, 10, 64)
    sig := strings.ToLower(strings.TrimPrefix(signature, "sha256="))
    if err != nil || sig == "" {
        return ErrMissing
    }
    if !hmac.Equal([]byte(Sign(v.secret, ts, body)), []byte(sig)) {
        return ErrSignature
    }
    now := v.now()
    if now.Sub(time.Unix(ts, 0)).Abs() > tolerance {
        return ErrStale
    }
    if v.seen.check(sig, now) {
        return ErrReplayed
    }
    return nil
}

// Handler verifies, then hands next a request whose body can be read again.
func Handler(secret []byte, next http.Handler) http.Handler {
    v := NewVerifier(secret)
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, MaxBody))
        if err != nil {
            http.Error(w, "body too large", http.StatusRequestEntityTooLarge)
            return
        }
        err = v.Check(r.Header.Get("X-Timestamp"), r.Header.Get("X-Signature"), body)
        if err != nil {
            http.Error(w, err.Error(), statusOf(err))
            return
        }
        r.Body = io.NopCloser(bytes.NewReader(body))
        next.ServeHTTP(w, r)
    })
}

func statusOf(err error) int {
    switch err {
    case ErrMissing:
        return http.StatusBadRequest
    case ErrReplayed:
        return http.StatusConflict
    }
    return http.StatusUnauthorized
}`,
    GO`
mux.Handle("/hooks/billing", webhooks.Handler([]byte(os.Getenv("HOOK_SECRET")), http.HandlerFunc(handleEvent)))

// sending your own: set X-Timestamp and X-Signature: webhooks.Sign(secret, ts, body)`,
    GO`
var secret = []byte("s3cret")

func fixed(v *Verifier, t int64) { v.now = func() time.Time { return time.Unix(t, 0) } }

func TestAcceptsOnce(t *testing.T) {
    v := NewVerifier(secret)
    fixed(v, 1_700_000_000)
    sig := Sign(secret, 1_700_000_000, []byte("{}"))
    if err := v.Check("1700000000", sig, []byte("{}")); err != nil {
        t.Fatal(err)
    }
    if err := v.Check("1700000000", sig, []byte("{}")); !errors.Is(err, ErrReplayed) {
        t.Fatalf("got %v", err)
    }
}

func TestRejectsTamperedStaleAndMissing(t *testing.T) {
    v := NewVerifier(secret)
    fixed(v, 1_700_000_000)
    if err := v.Check("1700000000", Sign(secret, 1_700_000_000, []byte("{}")), []byte("{ }")); !errors.Is(err, ErrSignature) {
        t.Fatalf("tampered: %v", err)
    }
    if err := v.Check("1699990000", Sign(secret, 1_699_990_000, []byte("{}")), []byte("{}")); !errors.Is(err, ErrStale) {
        t.Fatalf("stale: %v", err)
    }
    if err := v.Check("", "abc", nil); !errors.Is(err, ErrMissing) {
        t.Fatalf("missing: %v", err)
    }
}

func TestHandlerPassesBodyOn(t *testing.T) {
    var got string
    h := Handler(secret, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        b, _ := io.ReadAll(r.Body)
        got = string(b)
    }))
    ts := strconv.FormatInt(time.Now().Unix(), 10)
    n, _ := strconv.ParseInt(ts, 10, 64)
    req := httptest.NewRequest("POST", "/", strings.NewReader("{\"ok\":true}"))
    req.Header.Set("X-Timestamp", ts)
    req.Header.Set("X-Signature", "sha256="+Sign(secret, n, []byte("{\"ok\":true}")))
    rec := httptest.NewRecorder()
    h.ServeHTTP(rec, req)
    if rec.Code != 200 || got != "{\"ok\":true}" {
        t.Fatalf("code=%d body=%q", rec.Code, got)
    }
}`,
  ),
  files: [
    {
      path: "sign.go",
      code: GO`
// Sign is the hex HMAC-SHA256 of "<timestamp>.<body>". Use it to send your own webhooks too.
func Sign(secret []byte, ts int64, body []byte) string {
    mac := hmac.New(sha256.New, secret)
    mac.Write([]byte(strconv.FormatInt(ts, 10) + "."))
    mac.Write(body)
    return hex.EncodeToString(mac.Sum(nil))
}`,
    },
    {
      path: "replay.go",
      code: GO`
// replayCache remembers signatures just long enough to matter: anything older fails the time check anyway.
type replayCache struct {
    mu   sync.Mutex
    ttl  time.Duration
    seen map[string]time.Time
}

func newReplayCache(ttl time.Duration) *replayCache {
    return &replayCache{ttl: ttl, seen: map[string]time.Time{}}
}

func (c *replayCache) check(sig string, now time.Time) bool {
    c.mu.Lock()
    defer c.mu.Unlock()
    for k, t := range c.seen {
        if now.Sub(t) > c.ttl {
            delete(c.seen, k)
        }
    }
    if _, ok := c.seen[sig]; ok {
        return true
    }
    c.seen[sig] = now
    return false
}`,
    },
    {
      path: "README.md",
      code: C`
# Webhook receiver

Verifies that a webhook really came from the sender.

- HMAC-SHA256 over "<timestamp>.<raw body>", compared in constant time.
- Timestamps outside the window are refused, and each signature works once.
- Bodies over 1 MiB are refused before any work is done.`,
    },
  ],
};

const hookPy = {
  ...V(
    "webhook.py",
    C`
from .replay import ReplayCache
from .verify import sign, verify

__all__ = ["Verifier", "WebhookError", "sign", "verify"]

# How far a timestamp may drift from now. Older requests are treated as replays.
TOLERANCE = 300


class WebhookError(Exception):
    def __init__(self, status: int, reason: str):
        super().__init__(reason)
        self.status = status


class Verifier:
    """Framework-free: call check() with the two headers and the raw body (Flask, Django, FastAPI, Lambda)."""

    def __init__(self, secret: bytes, now=time.time):
        if not secret:
            raise ValueError("webhook secret is empty")
        self.secret, self.now = secret, now
        self.seen = ReplayCache(TOLERANCE)

    def check(self, timestamp, signature, body: bytes) -> None:
        sig = (signature or "").removeprefix("sha256=").lower()
        try:
            ts = int(timestamp)
        except (TypeError, ValueError):
            raise WebhookError(400, "missing timestamp or signature") from None
        if not sig:
            raise WebhookError(400, "missing timestamp or signature")
        if not verify(self.secret, ts, body, sig):
            raise WebhookError(401, "bad signature")
        now = self.now()
        if abs(now - ts) > TOLERANCE:
            raise WebhookError(401, "timestamp outside the window")
        if self.seen.check(sig, now):
            raise WebhookError(409, "already delivered")`,
    C`
hooks = Verifier(os.environ["HOOK_SECRET"].encode())

@app.post("/hooks/billing")
def billing():
    try:
        hooks.check(request.headers.get("X-Timestamp"), request.headers.get("X-Signature"), request.get_data())
    except WebhookError as e:
        abort(e.status)
    ...`,
    C`
from .webhook import Verifier, WebhookError, sign

SECRET = b"s3cret"
NOW = 1_700_000_000


def test_accepts_once():
    v = Verifier(SECRET, now=lambda: NOW)
    sig = sign(SECRET, NOW, b"{}")
    v.check(str(NOW), sig, b"{}")
    with pytest.raises(WebhookError, match="already delivered"):
        v.check(str(NOW), sig, b"{}")


def test_rejects_tampered_stale_and_missing():
    v = Verifier(SECRET, now=lambda: NOW)
    with pytest.raises(WebhookError, match="bad signature"):
        v.check(str(NOW), sign(SECRET, NOW, b"{}"), b"{ }")
    with pytest.raises(WebhookError, match="outside the window"):
        v.check(str(NOW - 3600), sign(SECRET, NOW - 3600, b"{}"), b"{}")
    with pytest.raises(WebhookError, match="missing"):
        v.check(None, "abc", b"{}")


def test_accepts_sha256_prefix():
    Verifier(SECRET, now=lambda: NOW).check(str(NOW), "sha256=" + sign(SECRET, NOW, b"x"), b"x")`,
  ),
  files: [
    {
      path: "verify.py",
      code: C`
import hashlib
import hmac


def sign(secret: bytes, ts: int, body: bytes) -> str:
    """hex HMAC-SHA256 of "<timestamp>.<body>". Use it to send your own webhooks too."""
    return hmac.new(secret, str(ts).encode() + b"." + body, hashlib.sha256).hexdigest()


def verify(secret: bytes, ts: int, body: bytes, sig: str) -> bool:
    return hmac.compare_digest(sign(secret, ts, body), sig)`,
    },
    {
      path: "replay.py",
      code: C`
import threading


class ReplayCache:
    """Remembers signatures just long enough to matter: anything older fails the time check anyway."""

    def __init__(self, ttl: float):
        self.ttl, self.seen = ttl, {}
        self.lock = threading.Lock()

    def check(self, sig: str, now: float) -> bool:
        with self.lock:
            self.seen = {k: t for k, t in self.seen.items() if now - t <= self.ttl}
            if sig in self.seen:
                return True
            self.seen[sig] = now
            return False`,
    },
    {
      path: "README.md",
      code: C`
# Webhook receiver

Verifies that a webhook really came from the sender.

- HMAC-SHA256 over "<timestamp>.<raw body>", compared in constant time.
- Timestamps outside the window are refused, and each signature works once.
- Headers: X-Timestamp (unix seconds) and X-Signature (hex, optional "sha256=" prefix).`,
    },
  ],
};

const hookOptions = [
  select(
    "window",
    "Time window",
    "How old a request may be before it is refused.",
    [
      { id: "five", label: "5 minutes" },
      { id: "one", label: "1 minute" },
      { id: "fifteen", label: "15 minutes" },
    ],
    "five",
    {
      TypeScript: {
        one: [rep(hookTs.code, "const TOLERANCE_SEC = 300;", "const TOLERANCE_SEC = 60;")],
        fifteen: [rep(hookTs.code, "const TOLERANCE_SEC = 300;", "const TOLERANCE_SEC = 900;")],
      },
      Go: {
        one: [rep(hookGo.code, "const tolerance = 5 * time.Minute", "const tolerance = 1 * time.Minute")],
        fifteen: [rep(hookGo.code, "const tolerance = 5 * time.Minute", "const tolerance = 15 * time.Minute")],
      },
      Python: {
        one: [rep(hookPy.code, "TOLERANCE = 300", "TOLERANCE = 60")],
        fifteen: [rep(hookPy.code, "TOLERANCE = 300", "TOLERANCE = 900")],
      },
    },
  ),
  toggle("log", "Log rejected requests", "Print a line when a request is refused, so attacks show up in your logs.", {
    TypeScript: { on: [after(hookTs.code, "const err = e as WebhookError;", 'console.warn("webhook refused: " + err.message);')] },
    Go: { on: [after(hookGo.code, 'err = v.Check(r.Header.Get("X-Timestamp"), r.Header.Get("X-Signature"), body)', "if err != nil {", '\tslog.Warn("webhook refused", "err", err, "path", r.URL.Path)', "}")] },
    Python: { on: [after(hookPy.code, "def check(self, timestamp, signature, body: bytes) -> None:", "    try:", "        self._check(timestamp, signature, body)", "    except WebhookError as e:", '        logging.getLogger("webhooks").warning("webhook refused: %s", e)', "        raise", "", "def _check(self, timestamp, signature, body: bytes) -> None:")] },
  }),
];

const common = { published: true };

export const SEED = [
  {
    ...common,
    id: "password-hashing",
    title: "Password hashing",
    category: "Auth",
    languages: ["Go", "TypeScript", "Python"],
    variants: { Go: pwGo, TypeScript: pwTs, Python: pwPy },
    deps: "golang.org/x/crypto (Go) · standard library (TS, Python)",
    updated: "2026-12-04",
    note: "Slow, salted hashes, one self-describing string, rehash when you raise the cost.",
    about:
      "Hashes passwords with a memory-hard algorithm (Argon2id in Go, scrypt in TypeScript and Python) and stores the parameters alongside the hash, so you can raise the cost later and rehash users the next time they sign in.",
    notes: [
      "Comparison is constant-time, so verification does not leak timing.",
      "The default cost follows the OWASP recommendation for interactive logins (Argon2id m=19 MiB, t=2; scrypt N=2^14, r=8).",
      "Hashes are self-describing: algorithm, cost and salt travel with the key. Go writes the standard PHC string other Argon2 libraries read.",
      "Raise the cost and needsRehash / the rehash flag upgrades each user at their next login.",
      "A stored hash that asks for absurd cost is refused, not computed, so a tampered row can't pin your CPU.",
    ],
    options: [
      select(
        "cost",
        "Cost profile",
        "How expensive each hash is to compute. Higher is safer and slower.",
        [
          { id: "interactive", label: "Interactive" },
          { id: "strong", label: "Strong" },
        ],
        "interactive",
        {
          Go: {
            strong: [
              rep(pwGo.code, "// Cost profile: OWASP minimum for interactive logins.", "// Cost profile: stronger settings for admins and secrets."),
              rep(pwGo.code, "timeCost  = 2", "timeCost  = 3"),
              rep(pwGo.code, "memoryKiB = 19 * 1024", "memoryKiB = 64 * 1024"),
              rep(pwGo.code, "threads   = 1", "threads   = 4"),
            ],
          },
          TypeScript: {
            strong: [
              rep(pwTs.code, "// Cost profile: interactive logins.", "// Cost profile: stronger settings for admins and secrets."),
              rep(pwTs.code, "const COST = { N: 2 ** 14, r: 8, p: 1 };", "const COST = { N: 2 ** 15, r: 8, p: 2 };"),
            ],
          },
          Python: {
            strong: [
              rep(pwPy.code, "# Cost profile: interactive logins.", "# Cost profile: stronger settings for admins and secrets."),
              rep(pwPy.code, "N, R, P = 2**14, 8, 1", "N, R, P = 2**15, 8, 2"),
            ],
          },
        },
      ),
      toggle("pepper", "Add a pepper", "Mix a server-side secret (PASSWORD_PEPPER) into every hash with HMAC, so a stolen database alone is not enough. Refuses to run without it.", {
        Go: {
          on: [
            rep(pwGo.code, "input := []byte(pw)", "input := pepper(pw)"),
            append(pwGo.code, [
              "",
              "// pepper mixes in a server secret kept outside the database. Missing it is a crash, not a silent downgrade.",
              "func pepper(pw string) []byte {",
              '\tsecret := os.Getenv("PASSWORD_PEPPER")',
              "\tif len(secret) < 16 {",
              '\t\tpanic("password: PASSWORD_PEPPER must be set (16+ characters)")',
              "\t}",
              "\tm := hmac.New(sha256.New, []byte(secret))",
              "\tm.Write([]byte(pw))",
              "\treturn m.Sum(nil)",
              "}",
            ]),
          ],
        },
        TypeScript: {
          on: [
            rep(pwTs.code, "const input = pw;", "const input = pepper(pw);"),
            append(pwTs.code, [
              "",
              "// mixes in a server secret kept outside the database. Missing it is an error, not a silent downgrade.",
              "function pepper(pw: string): Buffer {",
              "  const secret = process.env.PASSWORD_PEPPER;",
              '  if (!secret || secret.length < 16) throw new Error("PASSWORD_PEPPER must be set (16+ characters)");',
              '  return createHmac("sha256", secret).update(pw).digest();',
              "}",
            ]),
          ],
        },
        Python: {
          on: [
            rep(pwPy.code, "data = pw.encode()", "data = _pepper(pw)"),
            append(pwPy.code, [
              "",
              "",
              "def _pepper(pw: str) -> bytes:",
              '    """Mixes in a server secret kept outside the database. Missing it is an error, not a silent downgrade."""',
              '    secret = os.environ.get("PASSWORD_PEPPER", "")',
              "    if len(secret) < 16:",
              '        raise RuntimeError("PASSWORD_PEPPER must be set (16+ characters)")',
              "    return hmac.new(secret.encode(), pw.encode(), hashlib.sha256).digest()",
            ]),
          ],
        },
      }),
    ],
    presets: [{ id: "hardened", label: "Hardened", values: { cost: "strong", pepper: "on" } }],
  },
  {
    ...common,
    id: "jwt-signing",
    title: "JWT signing",
    category: "Auth",
    languages: ["TypeScript", "Go", "Python"],
    variants: { TypeScript: jwtTs, Go: jwtGo, Python: jwtPy },
    deps: "none (Web Crypto · standard library)",
    updated: "2026-11-19",
    note: "HMAC-signed tokens with expiry and a strict algorithm check.",
    about:
      "Signs and verifies compact JWTs with HS256 using only the standard library. It refuses any token whose header names a different algorithm, which closes the classic 'alg: none' hole.",
    notes: [
      "Only HS256 is accepted. The header is checked before the signature, which closes alg:none and algorithm confusion.",
      "Signatures are compared in constant time (crypto.subtle.verify, hmac.Equal, compare_digest).",
      "exp is required and enforced with 30s of clock skew; nbf is honoured when present.",
      "Keys shorter than 32 bytes are refused, so an empty env var fails at startup instead of signing with nothing.",
      "No dependencies: it runs on Node 20+, Deno, Bun and edge runtimes.",
    ],
    options: [],
  },
  {
    ...common,
    id: "csrf-protection",
    title: "CSRF protection",
    category: "Security",
    languages: ["Go", "TypeScript", "Python"],
    variants: { Go: csrfGo, TypeScript: csrfTs, Python: csrfPy },
    deps: "none: crypto/hmac (Go) · node:crypto (TS) · hmac (Python)",
    updated: "2026-11-28",
    note: "Signed tokens bound to the session. Bearer requests are skipped.",
    about:
      "Middleware that issues a signed token per session and checks it on every unsafe request. Requests authenticated with a bearer token are not cookie-driven, so they are let through.",
    notes: [
      "Tokens are HMAC-signed and bound to the session ID, not stored server-side.",
      "GET, HEAD, OPTIONS and TRACE are treated as safe and never checked.",
      "Reads the token from the X-CSRF-Token header or a csrf_token form field.",
      "Refuses to start with a key shorter than 32 bytes, so a missing env var fails loudly instead of signing with nothing.",
    ],
    options: [],
  },
  {
    ...common,
    id: "webhook-signatures",
    title: "Webhook receiver",
    category: "Security",
    languages: ["TypeScript", "Go", "Python"],
    variants: { TypeScript: hookTs, Go: hookGo, Python: hookPy },
    deps: "none: standard library only (works with Express, Flask, net/http or no framework)",
    updated: "2026-12-04",
    note: "A whole folder: verify signatures, refuse old requests, accept each one once.",
    about:
      "A small folder you drop into a project. It checks the HMAC signature on incoming webhooks, refuses requests with old timestamps, and remembers signatures so the same request cannot be replayed.",
    notes: [
      "It needs the raw request body. A parsed and re-serialised body will not match the signature.",
      "Signature first, then the time window, then replay: 400 missing headers, 401 bad or stale, 409 already delivered.",
      "Verifier.check is framework-free; the Express middleware and Go Handler are thin wrappers. Go caps bodies at 1 MiB before hashing.",
      "sign() is exported, so the same folder sends webhooks your partners can verify.",
      "The replay cache is in memory; use a shared store if you run more than one instance.",
    ],
    options: hookOptions,
  },
  {
    ...common,
    id: "cors-allowlist",
    title: "CORS allowlist",
    category: "Security",
    languages: ["Go", "TypeScript", "Python"],
    variants: { Go: corsGo, TypeScript: corsTs, Python: corsPy },
    deps: "none: net/http (Go) · node:http, works with Express (TS) · WSGI, works with Flask and Django (Python)",
    updated: "2026-11-12",
    note: "Exact-match origins, correct preflights, and a Vary header that caches right.",
    about:
      "A CORS middleware that only reflects origins you list, answers preflight requests properly and always sets Vary: Origin so shared caches do not serve one origin's answer to another.",
    notes: [
      "No wildcards and no regex: exact origins only, on purpose. Origins are compared case-insensitively, trailing slash ignored.",
      "Vary: Origin is always set, even when the origin is refused, so a CDN never serves one origin's answer to another.",
      "Preflights (OPTIONS + Access-Control-Request-Method) are answered with 204 by the middleware and never reach your routes.",
      "Credentials are off by default. Turning them on with a reflected origin is safe only because the list is exact.",
    ],
    options: [
      toggle("credentials", "Allow credentials", "Let browsers send cookies and auth headers with cross-origin requests.", {
        Go: { on: [after(corsGo.code, 'h.Set("Access-Control-Allow-Origin", origin)', 'h.Set("Access-Control-Allow-Credentials", "true")')] },
        TypeScript: { on: [after(corsTs.code, 'res.setHeader("Access-Control-Allow-Origin", allow);', 'res.setHeader("Access-Control-Allow-Credentials", "true");')] },
        Python: { on: [after(corsPy.code, 'extra.append(("Access-Control-Allow-Origin", origin))', 'extra.append(("Access-Control-Allow-Credentials", "true"))')] },
      }),
    ],
  },
  {
    ...common,
    id: "client-ip",
    title: "Client IP",
    category: "Security",
    languages: ["Go", "TypeScript", "Python"],
    variants: { Go: ipGo, TypeScript: ipTs, Python: ipPy },
    deps: "standard library",
    updated: "2026-11-02",
    note: "The real client behind proxies. Forged headers are never believed.",
    about:
      "Finds the address of the real client when your service sits behind load balancers. X-Forwarded-For is read from the right, skipping only proxies you trust.",
    notes: [
      "If the direct peer is not a trusted proxy, headers are ignored entirely.",
      "Read right to left: a client can put anything at the left of X-Forwarded-For, but not past your own proxy.",
      "Handles IPv6, ports, zone identifiers and IPv4-mapped addresses (::ffff:1.2.3.4 from dual-stack sockets).",
      "A garbage hop stops the walk instead of being skipped, so nothing left of it is believed.",
    ],
    options: [],
  },
  {
    ...common,
    id: "retry-backoff",
    title: "Retry with backoff",
    category: "Reliability",
    languages: ["TypeScript", "Go", "Python"],
    variants: { TypeScript: retryTs, Go: retryGo, Python: retryPy },
    deps: "none",
    updated: "2026-11-21",
    note: "Backoff between attempts, then give up cleanly. Add jitter and logging with a click.",
    about:
      "Retries a failing call with growing delays so a struggling service gets room to recover. Turn on jitter so a fleet of clients does not retry in lockstep, and pick the backoff curve that fits.",
    notes: [
      "Only transient failures are retried by default (network, 408, 429, 5xx). A 400 fails fast; mark your own with Permanent / shouldRetry.",
      "No wait after the final attempt: when it is over, you hear about it at once.",
      "Cancellable: pass an AbortSignal (TS) or a context (Go) and a stuck retry loop stops when you do.",
      "Delays are capped (30s by default) so a long outage never turns into hour-long sleeps.",
      "Jitter spreads retries out so recovering services are not stampeded. The Production preset turns it on.",
      "The last error is rethrown unchanged, so your catch blocks still work.",
    ],
    options: retryOptions,
    presets: [
      { id: "production", label: "Production", values: { jitter: "on", log: "on", strategy: "exponential" } },
      { id: "quiet", label: "Quiet and simple", values: { jitter: "off", log: "off", strategy: "fixed" } },
    ],
  },
  {
    ...common,
    id: "token-bucket",
    title: "Rate limiter",
    category: "Reliability",
    languages: ["TypeScript", "Go", "Python"],
    variants: { TypeScript: bucketTs, Go: bucketGo, Python: bucketPy },
    deps: "none",
    updated: "2026-12-04",
    note: "A token bucket that refills over time. Cheap and easy to reason about.",
    about:
      "A small in-memory token bucket. Each request takes a token; tokens refill at a steady rate up to a cap, which allows short bursts but holds a long-term average.",
    notes: [
      "RateLimiter keeps one bucket per key (IP, user, API key); TokenBucket is there when you need just one.",
      "Memory is bounded: past maxKeys, idle buckets are swept first, then the oldest. Rotating keys can't fill your RAM.",
      "Thread-safe in Go and Python; the Go test hammers one bucket from 500 goroutines and it never overspends.",
      "In-memory, so it limits per instance. For a fleet, put the same logic behind Redis (a Lua script or INCR + EXPIRE).",
    ],
    options: bucketOptions,
  },
  {
    ...common,
    id: "circuit-breaker",
    title: "Circuit breaker",
    category: "Reliability",
    languages: ["TypeScript", "Go", "Python"],
    variants: { TypeScript: breakerTs, Go: breakerGo, Python: breakerPy },
    deps: "none",
    updated: "2026-11-08",
    note: "Stop calling what is broken, then probe gently until it is back.",
    about:
      "Wraps a call and trips open after repeated failures. While open it fails fast; after a cool-down it lets one probe through and closes again if it succeeds.",
    notes: [
      "Fails fast while open, which protects both you and the dependency. The error tells you how long until the next probe.",
      "Exactly one probe at a time in half-open, so a recovering service is not flooded the moment the cool-down ends.",
      "A failed probe re-opens it for another full cool-down; one success closes it and resets the count.",
      "Counts consecutive failures. Wrap only the calls that hit the dependency, not your own validation errors.",
    ],
    options: [],
  },
  {
    ...common,
    id: "idempotency-key",
    title: "Idempotency keys",
    category: "Reliability",
    languages: ["Go", "TypeScript", "Python"],
    variants: { Go: idemGo, TypeScript: idemTs, Python: idemPy },
    deps: "standard library",
    updated: "2026-10-27",
    note: "Run a POST once, however many times the client retries it.",
    about:
      "Middleware that remembers the response to each Idempotency-Key header and replays it for retries, so a double-clicked 'Pay' button only charges once.",
    notes: [
      "A retry that arrives while the first call is still running gets 409, so two clicks can never both charge.",
      "The same key with a different body gets 422: a reused key is a client bug, not a replay.",
      "5xx answers and crashes are not remembered, so a call that failed can be retried for real.",
      "Replays carry Idempotent-Replayed: true. Scope client-sent keys per user (user id + key).",
      "The memory store is for one instance; plug in Redis (SET NX EX) for many.",
    ],
    options: [],
  },
  {
    ...common,
    id: "log-redaction",
    title: "Log redaction",
    category: "Observability",
    languages: ["Go", "TypeScript", "Python"],
    variants: { Go: redactGo, TypeScript: redactTs, Python: redactPy },
    deps: "none: log/slog (Go) · no packages (TS, Python)",
    updated: "2026-12-04",
    note: "Mask secrets before they reach your logs, by name and by shape.",
    about:
      "Masks sensitive values before they are written: by key name (token, password, email) and by shape (JWTs, card numbers, reset links).",
    notes: [
      "By name: password, secret, token, authorization, cookie, api key, email, ssn, matched anywhere in the key. Add your own (iban, dob).",
      "By shape, wherever they appear: JWTs, reset/verify links, ?token= params, emails, and card numbers that pass a Luhn check (order ids don't).",
      "Go wraps any slog.Handler, so groups, With() and errors are masked too. TS and Python return a masked copy and survive cycles.",
      "Python also ships RedactFilter, so one line on your handler masks every message.",
    ],
    options: [],
  },
  {
    ...common,
    id: "request-id",
    title: "Request ID",
    category: "Observability",
    languages: ["TypeScript", "Go", "Python"],
    variants: { TypeScript: ridTs, Go: ridGo, Python: ridPy },
    deps: "none: standard library only",
    updated: "2026-12-04",
    note: "One ID per request, passed along and printed in every log line.",
    about:
      "Middleware that reuses a sane incoming X-Request-ID or makes a new one, puts it on the response, and keeps it in the request context so your logger can read it anywhere.",
    notes: [
      "Incoming IDs must be 8–64 safe characters; anything else is replaced, so logs can't be forged through the header.",
      "The ID follows the request across awaits (AsyncLocalStorage), contexts (Go) and contextvars (Python).",
      "Works with plain node:http, Express and Connect; net/http; any WSGI app (Flask, Django).",
      "withRequestId / With let jobs and queue consumers carry an id too.",
    ],
    options: [],
  },
  {
    ...common,
    id: "structured-logger",
    title: "Structured logger",
    category: "Observability",
    languages: ["Go", "TypeScript", "Python"],
    variants: { Go: logGo, TypeScript: logTs, Python: logPy },
    deps: "none: log/slog (Go) · logging (Python) · no packages (TS)",
    updated: "2026-12-04",
    note: "JSON in production, readable text locally, one switch between them.",
    about:
      "Sets up logging once: JSON with a fixed set of fields in production, readable text on your machine, and the level from an environment variable.",
    notes: [
      "An unknown level falls back to info rather than failing to start.",
      "Extra fields ride along: slog attrs, extra={...} in Python, child() and a fields object in TypeScript. Errors become {name, message, stack}.",
      "No dependencies anywhere, so it starts in a Lambda, a container or a laptop the same way.",
    ],
    options: [],
  },
];

const TAGS = {
  "password-hashing": ["crypto", "login"],
  "jwt-signing": ["tokens", "crypto"],
  "csrf-protection": ["http", "middleware"],
  "webhook-signatures": ["http", "crypto", "webhooks"],
  "cors-allowlist": ["http", "middleware"],
  "client-ip": ["http", "proxy"],
  "retry-backoff": ["resilience", "http"],
  "token-bucket": ["rate-limit", "resilience"],
  "circuit-breaker": ["resilience"],
  "idempotency-key": ["http", "payments"],
  "log-redaction": ["logging", "privacy"],
  "request-id": ["http", "logging"],
  "structured-logger": ["logging"],
};
// What each block deliberately leaves to you. Honest limits build more trust than a longer feature list.
const LIMITS = {
  "password-hashing": ["Doesn't rate-limit login attempts: pair it with the rate limiter.", "Doesn't check password strength or breach lists."],
  "jwt-signing": ["No key rotation (kid) or asymmetric algorithms (RS256, EdDSA).", "No revocation: keep tokens short-lived, or keep a deny-list."],
  "csrf-protection": ["Doesn't replace SameSite cookies: set them too.", "Single-page apps still need to send the token header themselves."],
  "webhook-signatures": ["The replay cache is per process: use Redis or your DB for many instances.", "Each provider (Stripe, GitHub) has its own header format: map it to X-Timestamp / X-Signature."],
  "cors-allowlist": ["No wildcard or regex origins, by design.", "CORS is not auth: it only tells browsers what they may read."],
  "client-ip": ["Only as right as your trusted proxy list: list every hop you run.", "Doesn't geolocate or detect VPNs."],
  "retry-backoff": ["Doesn't make calls idempotent: retry only what is safe to repeat.", "No retry budget across requests: add a circuit breaker for that."],
  "token-bucket": ["Limits per instance; a fleet needs a shared store.", "Doesn't identify the caller: pass a key you trust (see Client IP)."],
  "circuit-breaker": ["State is per process, not shared across instances.", "Doesn't retry: combine it with retry-backoff, breaker outermost."],
  "idempotency-key": ["The memory store is per instance: plug in Redis (SET NX EX) for many.", "Clients must send the Idempotency-Key header themselves."],
  "log-redaction": ["Masks what it can recognise; a secret in a free-text field it can't see still leaks.", "Doesn't scrub logs that were already written."],
  "request-id": ["Doesn't propagate to outgoing calls: add the header when you call other services.", "Not a tracer: no spans or timing (use OpenTelemetry for that)."],
  "structured-logger": ["No log shipping or rotation: write to stdout and let the platform collect.", "No sampling: very hot paths should log less."],
};
SEED.forEach((b) => {
  b.tags = TAGS[b.id] || [];
  b.limits = b.limits || LIMITS[b.id] || [];
});

// ---------------------------------------------------------------- reading blocks

// A block as the pages read it: the first language is the "main" one, and its
// code is also exposed at the top level (block.code and friends).
export function normalize(raw) {
  const langs = (raw.languages || []).filter((l) => raw.variants && raw.variants[l]);
  const lang = langs[0] || "";
  const v = (raw.variants && raw.variants[lang]) || V("", "", "", "");
  return {
    ...raw,
    languages: langs,
    options: raw.options || [],
    notes: raw.notes || [],
    limits: raw.limits || [],
    tags: raw.tags || [],
    presets: raw.presets || [],
    license: raw.license || "MIT",
    version: raw.version || "1.0.0",
    language: lang,
    filename: v.filename,
    code: v.code,
    usage: v.usage,
    tests: v.tests,
  };
}

export const variantOf = (block, lang) => (block.variants && block.variants[lang]) || block.variants[block.languages[0]];

// The code a visitor sees for a language and a set of option choices.
export function codeFor(block, lang, values) {
  const l = block.languages.includes(lang) ? lang : block.languages[0];
  const base = variantOf(block, l);
  if (!base) return { lang: l, code: "", added: new Set(), conflicts: [] };
  return { lang: l, ...resolveCode(base.code, block.options, l, values) };
}

export const blocks = SEED.map(normalize);
export const blockById = (id) => blocks.find((b) => b.id === id);
export const lineCount = (b, lang) => {
  const v = lang ? variantOf(b, lang) : b;
  return (v.code || "").split("\n").length;
};

// What the filters show comes from the blocks that exist: add a block in a new
// language, category or tag and it appears here by itself.
export function categoriesOf(list) {
  const present = new Set(list.map((b) => b.category).filter(Boolean));
  const known = categories.slice(1).filter((c) => present.has(c));
  const extra = [...present].filter((c) => !categories.includes(c)).sort();
  return ["All", ...known, ...extra];
}

export function tagsOf(list) {
  const n = {};
  list.forEach((b) => (b.tags || []).forEach((t) => (n[t] = (n[t] || 0) + 1)));
  return Object.keys(n).sort((a, z) => n[z] - n[a] || a.localeCompare(z));
}

export function languagesOf(list) {
  const seen = [];
  list.forEach((b) => b.languages.forEach((l) => !seen.includes(l) && seen.push(l)));
  const order = LANGUAGES;
  return seen.sort((a, z) => (order.indexOf(a) + 99) % 99 - (order.indexOf(z) + 99) % 99 || a.localeCompare(z));
}
