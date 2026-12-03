// Blocks come from packages/registry: registry.json for the metadata and the
// files under blocks/ for the code. Vite inlines both at build time.
import registry from "../../../../packages/registry/registry.json";

const REGISTRY_DIR = "../../../../packages/registry/";
const sources = import.meta.glob("../../../../packages/registry/blocks/**/*", {
  query: "?raw",
  import: "default",
  eager: true,
});

const LANGUAGES = { go: "Go", ts: "TypeScript", js: "JavaScript", py: "Python" };

export const blocks = registry.items.map((item) => ({
  id: item.name,
  title: item.title,
  category: item.category,
  description: item.description,
  language: LANGUAGES[item.language] ?? item.language,
  dependencies: item.dependencies,
  files: item.files.map((f) => ({
    path: f.path,
    name: f.path.split("/").pop(),
    type: f.type,
    code: sources[REGISTRY_DIR + f.path] ?? "",
  })),
}));

export const categories = ["All", ...new Set(blocks.map((b) => b.category))];
