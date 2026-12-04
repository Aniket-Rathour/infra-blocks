// A small jest/vitest-compatible test(), it(), describe() and expect() so block tests run on plain node.
import { register } from "node:module";
import { test as nodeTest, describe as nodeDescribe } from "node:test";
import assert from "node:assert/strict";
register("./hooks.mjs", import.meta.url);

const matchers = (actual, negate = false) => {
  const check = (ok, msg) => {
    if (negate ? ok : !ok) throw new assert.AssertionError({ message: (negate ? "not " : "") + msg, actual });
  };
  const m = {
    toBe: (e) => check(Object.is(actual, e), "expected " + String(e) + ", got " + String(actual)),
    toEqual: (e) => check(isDeepEqual(actual, e), "expected deep equal " + JSON.stringify(e) + ", got " + JSON.stringify(actual)),
    toStrictEqual: (e) => check(isDeepEqual(actual, e), "expected strict deep equal"),
    toBeTruthy: () => check(!!actual, "expected truthy"),
    toBeFalsy: () => check(!actual, "expected falsy"),
    toBeNull: () => check(actual === null, "expected null"),
    toBeUndefined: () => check(actual === undefined, "expected undefined"),
    toBeDefined: () => check(actual !== undefined, "expected defined"),
    toBeLessThan: (n) => check(actual < n, "expected < " + n + ", got " + actual),
    toBeLessThanOrEqual: (n) => check(actual <= n, "expected <= " + n),
    toBeGreaterThan: (n) => check(actual > n, "expected > " + n + ", got " + actual),
    toBeGreaterThanOrEqual: (n) => check(actual >= n, "expected >= " + n),
    toContain: (x) => check(actual?.includes?.(x), "expected to contain " + String(x)),
    toMatch: (re) => check(typeof re === "string" ? String(actual).includes(re) : re.test(String(actual)), "expected to match " + re),
    toHaveLength: (n) => check(actual?.length === n, "expected length " + n + ", got " + actual?.length),
    toHaveProperty: (k) => check(actual != null && k in Object(actual), "expected property " + k),
    toBeInstanceOf: (C) => check(actual instanceof C, "expected instance of " + C.name),
    toThrow: (want) => {
      let threw = false, err;
      try {
        typeof actual === "function" ? actual() : (() => { throw actual; })();
      } catch (e) {
        threw = true;
        err = e;
      }
      const okMsg = !want || (want instanceof RegExp ? want.test(err?.message) : typeof want === "function" ? err instanceof want : String(err?.message).includes(want));
      check(threw && okMsg, "expected to throw" + (want ? " " + want : "") + (err ? ", got " + err?.message : ""));
    },
  };
  return m;
};
function isDeepEqual(a, b) {
  try {
    assert.deepStrictEqual(a, b);
    return true;
  } catch {
    return false;
  }
}
globalThis.expect = (actual) => {
  const m = matchers(actual);
  m.not = matchers(actual, true);
  const wrap = (p, kind) =>
    new Proxy({}, {
      get: (_, k) => async (...a) => {
        let v, threw = false;
        try { v = await p; } catch (e) { v = e; threw = true; }
        if (kind === "resolves" && threw) throw new assert.AssertionError({ message: "expected to resolve, rejected with " + v?.message });
        if (kind === "rejects" && !threw) throw new assert.AssertionError({ message: "expected to reject, resolved with " + String(v) });
        if (kind === "rejects" && k === "toThrow") return matchers(() => { throw v; })[k](...a);
        return matchers(v)[k](...a);
      },
    });
  m.resolves = wrap(actual, "resolves");
  m.rejects = wrap(actual, "rejects");
  return m;
};
globalThis.test = globalThis.it = (name, fn) => nodeTest(name, fn);
globalThis.describe = (name, fn) => nodeDescribe(name, fn);
globalThis.beforeEach = () => {};
