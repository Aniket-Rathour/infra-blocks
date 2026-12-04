// @infra-blocks/core: one engine for the CLI, the editor extension and the AI skills.
export { DEFAULT_REGISTRY, openRegistry, search, suggest } from "./registry.js";
export { detectProject, readConfig, join, LANG_FILES } from "./project.js";
export { planBlock, barrelFor, resolveValues, pickLanguage, importLineFor, folderName, hash, LOCK, EXT } from "./plan.js";
export { openWorkspace, add, remove, status, update, changedFiles } from "./workspace.js";
export { exportsOf } from "./exports.js";
export { resolveCode } from "./patch.js";
export { doctor, fixBarrels } from "./doctor.js";
