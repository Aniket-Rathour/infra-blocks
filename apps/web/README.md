# apps/web

The infra-blocks landing page. Only the landing page, plus a small browse page it links to.

## What is on the page

1. **Hero.** A tabletop with one block waiting and a project that is already half built. As you scroll, a hand picks the block up, carries it over, and sets it into the project. The five block types (auth, security, rate limit, logs, retry) are in the dock, and hovering one lifts its block on the table. Built with three.js; the blocks are polished porcelain, piano black, chrome, and graphite.
2. **Strip.** One short line of facts about every block.
3. **Featured.** Three example blocks in macOS-style windows, with working Copy and Download, and a search box that opens the browse page.
4. **How it works.** Find, take, ship, each with a small live demo, and what every block ships with.
5. **For AI.** The planned Claude plugin, VS Code extension, and command line, each with an animated demo.
6. **Footer.** A scroll-driven particle field on a background that fades from white to pitch black. Each stage carries a message: the blocks, the tools around them, and shipping. It ends with a stack of blocks.

The browse page lives at `#/browse` (a hash route, so it works on any static host) and lists every block with search and category filters. The landing page deliberately shows only three.

## Run it

From the repository root:

```bash
npm install
npm run dev -w @infra-blocks/web
```

Build for production with `npm run build -w @infra-blocks/web`.

## Stack

React, Vite, three.js with `@react-three/fiber` and `@react-three/drei`, and Lenis for smooth scrolling. Everything else is plain CSS.

## Layout

- `src/sections/`: one file per section, each with its own styles.
- `src/pages/Browse.jsx`: the full block list.
- `src/components/CodeWindow.jsx`: a block shown as a window.
- `src/three/`: the hero scene and its timeline, and the footer particle field with its shapes and scroll timeline.
- `src/lib/`: scroll, router, syntax colouring, DOM helpers, and an error boundary.
- `src/data/blocks.js`: sample blocks. They are placeholders until the registry has content.

## Notes

- Each 3D canvas pauses while it is off screen.
- If WebGL is unavailable the page still loads; the hero falls back to its text and dock.
- Motion respects `prefers-reduced-motion` for scrolling and reveals.
