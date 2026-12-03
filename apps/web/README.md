# apps/web

The infra-blocks landing page: a React + Vite app with no other runtime dependencies.

It shows the hero, a searchable and filterable list of blocks with working Copy and Download buttons, how it works, and the planned AI integrations.

The blocks come from `packages/registry`: `src/data/blocks.js` reads `registry.json` and the files under `blocks/`, and Vite inlines them at build time. Add a block to the registry and it shows up here.

## Run it

From the repository root:

```bash
npm install
npm run dev -w @infra-blocks/web
```

Build for production with `npm run build -w @infra-blocks/web`.

## Layout

- `src/App.jsx`: all sections of the page.
- `src/styles.css`: the visual design (ink-wash look, light theme).
- `src/data/blocks.js`: loads the registry.
- `src/utils.js`: copy, download, reveal-on-scroll, and parallax helpers.
