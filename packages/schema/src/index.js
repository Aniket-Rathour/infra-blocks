// The manifest format for infra-blocks.
//
// registry.json is { name, homepage, items: [Block] }.
// A Block is:
//   name                  unique id, lowercase words joined by "-"
//   title                 short display name
//   category              one word or phrase used to group blocks
//   language              e.g. "go", "ts"
//   description           what the block does and why it is safe to use
//   dependencies          packages the block needs from outside (may be empty)
//   registryDependencies  names of other blocks it needs (may be empty)
//   files                 [{ path, type }] where type is "source" or "test";
//                         path is relative to the registry folder

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FILE_TYPES = ["source", "test"];

/**
 * Check a parsed registry.json. Returns a list of problems; an empty list means valid.
 * `fileExists(path)` is injected so this works in Node and in the browser.
 */
export function validateRegistry(registry, { fileExists } = {}) {
  const errors = [];
  if (!registry || typeof registry !== "object") return ["registry must be an object"];
  if (!Array.isArray(registry.items)) return ["registry.items must be an array"];

  const names = new Set(registry.items.map((i) => i && i.name));
  const seen = new Set();

  registry.items.forEach((item, idx) => {
    const where = "items[" + idx + "]" + (item && item.name ? " (" + item.name + ")" : "");
    if (!item || typeof item !== "object") {
      errors.push(where + ": must be an object");
      return;
    }
    if (typeof item.name !== "string" || !NAME.test(item.name)) {
      errors.push(where + ": name must be lowercase words joined by '-'");
    } else if (seen.has(item.name)) {
      errors.push(where + ": duplicate name");
    } else {
      seen.add(item.name);
    }
    for (const key of ["title", "category", "language", "description"]) {
      if (typeof item[key] !== "string" || !item[key].trim()) {
        errors.push(where + ": " + key + " is required");
      }
    }
    for (const key of ["dependencies", "registryDependencies"]) {
      if (!Array.isArray(item[key]) || item[key].some((d) => typeof d !== "string")) {
        errors.push(where + ": " + key + " must be an array of strings");
      }
    }
    for (const dep of item.registryDependencies || []) {
      if (!names.has(dep)) errors.push(where + ": unknown registry dependency '" + dep + "'");
    }
    if (!Array.isArray(item.files) || item.files.length === 0) {
      errors.push(where + ": files must be a non-empty array");
      return;
    }
    if (!item.files.some((f) => f && f.type === "source")) {
      errors.push(where + ": needs at least one source file");
    }
    for (const f of item.files) {
      if (!f || typeof f.path !== "string" || !FILE_TYPES.includes(f.type)) {
        errors.push(where + ": each file needs a path and a type of source or test");
      } else if (fileExists && !fileExists(f.path)) {
        errors.push(where + ": file not found: " + f.path);
      }
    }
  });
  return errors;
}
