This is a standalone browser game (no backend, no Reddit/Devvit).

## Tech Stack

- TypeScript, Vite (multi-page build), Three.js (3D scenes), Phaser 3 (title screen)

## Layout

- `src/client/*.html` — one page per game record; every page must be listed in `build.rollupOptions.input` in `vite.config.ts`.
- `src/client/game/` — game code. Shared helpers: `engine.ts`, `audio.ts`, `timer.ts`, `quit.ts`, `fallback.ts`, `textures.ts`.
- `public/` — static assets served from the site root.

## Rules

- Navigate between records with relative URLs (`window.location.href = 'routes.html?t0=…'`).
- No inline `<script>` blocks; use `<script type="module" src="./game/x.ts">`.
- Keep asset paths relative so the build works under any sub-path.

## Commands

- `npm run dev`, `npm run build`, `npm run preview`, `npm run type-check`, `npm run lint`

## Code Style

- Prefer type aliases over interfaces; prefer named exports.
