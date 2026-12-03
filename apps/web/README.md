# apps/web

The infra-blocks landing page. Only the landing page: nothing else in the repository depends on it.

## What is on the page

1. **Hero.** A refractive glass crystal that keeps morphing, on a wired pedestal, in front of a huge word that shows through it. Built with three.js; the crystal's surface is displaced by noise every frame and rendered with a transmission material.
2. **Manifesto.** One statement that reveals word by word as you scroll, over a slowly breathing green tint.
3. **Blocks.** Glass cards over a large ghost word. Search, filter by category, and copy or download each block.
4. **Split.** A black and white scene with a glass slab that follows the pointer.
5. **For AI.** The planned Claude plugin and VS Code extension, with a terminal example.
6. **Footer.** A scroll-driven particle field. The background fades from white to pitch black while about 80,000 points morph through dotted tiles, a galaxy, orbits, a black hole, and a sphere with light streaks. An ASCII layer takes over the right of a divider that follows the pointer.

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
- `src/three/HeroScene.jsx`: the crystal, pedestal, and the word behind it.
- `src/three/FooterField.jsx`, `shapes.js`, `morph.js`: the particle field, the point clouds it morphs between, and the scroll timeline.
- `src/lib/`: scroll, DOM helpers, a noise function, and an error boundary.
- `src/data/blocks.js`: the sample blocks shown on the page. They are placeholders until the registry has content.

## Notes

- Each 3D canvas pauses while it is off screen.
- If WebGL is unavailable the page still loads; the hero falls back to the plain word.
- Motion respects `prefers-reduced-motion` for scrolling and reveals.
