# apps/web

The infra-blocks website: the landing page and every page it links to. Frontend only for now; anything that would need a server (sign-in, saved blocks, waitlists, votes, submissions) is kept in the browser's localStorage so every button already works.

## What is on the page

1. **Hero.** A tabletop with one block waiting and a project that is already half built. As you scroll, a hand picks the block up, carries it over, and sets it into the project. The five block types (auth, security, rate limit, logs, retry) are in the dock, and hovering one lifts its block on the table. Built with three.js; the blocks are polished porcelain, piano black, chrome, and graphite.
2. **Strip.** One short line of facts about every block.
3. **Featured.** Three example blocks in macOS-style windows, with working Copy and Download, and a search box that opens the browse page.
4. **How it works.** Find, take, ship, each with a small live demo, and what every block ships with.
5. **For AI.** The planned Claude plugin, VS Code extension, and command line, each with an animated demo.
6. **Footer.** A scroll-driven particle field on a background that fades from white to pitch black. Each stage carries a message: the blocks, the tools around them, and shipping. It ends with a stack of blocks.

## Pages

All routes are hash routes, so the site works on any static host. Every inner page uses the landing page's look: paper white, ink black, glass panels, serif italics, and the same dark footer.

| Route | Page |
| --- | --- |
| `#/` | Landing page |
| `#/browse` | Every block, with a filter sidebar (search, category, language, customizable, saved, sort) and a card or list view. Filters stay in the URL. |
| `#/blocks/:id` | One block: pick a language, flip the admin's toggles and choices and watch the code change, copy a matching install command, share the exact setup by link. |
| `#/saved` | Starred blocks, with one command to add them all and a download of the lot. |
| `#/docs/:page` | Introduction, quick start, anatomy of a block, CLI, Claude plugin, VS Code, writing a block, FAQ. |
| `#/tools/:id` | Claude plugin, VS Code and CLI, each with its live demo, progress and a waitlist. |
| `#/roadmap` | Now, next and later, with votes. |
| `#/changelog` | What changed, filterable. |
| `#/submit` | Propose a block, with validation and a list of your submissions. |
| `#/about` | Why the library exists. |
| `#/login`, `#/signup`, `#/account` | Sign in (email or GitHub, simulated) and an account page. |
| `/admin` (typed in, never linked) | The workshop, behind a staff ID + password. First visit creates the owner account. Tabs: Blocks, Inbox, Team, Mail, Activity. |
| `/admin/new`, `/admin/edit/:id` | The block editor: details, code per language, options with a live diff, a visitor preview, and version history. |
| anything else | A 404 page. |

## Blocks, languages and options

A block has one main version of its code per language and any number of options (toggles or choices). An option does not store code; it stores a *patch* (which lines to drop and which to add), so editing the main code later keeps the options attached. The engine is `src/lib/patch.js`, the admin checks are in `src/lib/admin.js`, and `src/data/blocks.js` holds the seed library. The library lives in localStorage today (`catalog` in `src/lib/store.js`); every record is plain JSON, ready for a database table.

Press ⌘K (Ctrl K) or `/` anywhere to search blocks, docs and pages.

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
- `src/pages/`: every page outside the landing page, with shared styles in `pages.css`.
- `src/components/Page.jsx`: the frame inner pages share (header, footer, code panel, command line, save button).
- `src/components/Palette.jsx` and `Toast.jsx`: the ⌘K search and the little confirmations.
- `src/lib/route.jsx`: the hash router and `<Link>`.
- `src/lib/store.js`: everything the site remembers, in localStorage, until there is a backend.
- `src/data/docs.jsx`: the docs content.
- `src/components/CodeWindow.jsx`: a block shown as a window.
- `src/three/`: the hero scene and its timeline, and the footer particle field with its shapes and scroll timeline.
- `src/lib/`: scroll, router, syntax colouring, DOM helpers, and an error boundary.
- `src/data/blocks.js`: sample blocks with source, usage, tests and notes. They are placeholders until the registry has content.

## Notes

- Each 3D canvas pauses while it is off screen.
- If WebGL is unavailable the page still loads; the hero falls back to its text and dock.
- Motion respects `prefers-reduced-motion` for scrolling and reveals.
