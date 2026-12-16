# The Lighthouse Protocol

*"Some secrets are lost at sea. Others are buried beneath the lighthouse."*

A 3D first-person mystery in four records, playable in any modern desktop browser.
Built with **TypeScript**, **Vite**, **Three.js** (3D world) and **Phaser** (title screen).
Fully standalone — no backend, no accounts, no platform SDK.

## Requirements

- Node.js 22.2+

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the Vite dev server at http://localhost:5173 |
| `npm run build` | Type-check and build a static site into `dist/` |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm run type-check` | TypeScript only |
| `npm run lint` | ESLint |

## Project layout

```
src/client/
  index.html     Surface — pier & lighthouse (+ Phaser title screen)
  archive.html   Record 1 — The Names
  routes.html    Record 2 — The Sea Caves
  evidence.html  Record 3 — Evidence
  final.html     Record 4 — Finale
  game/          TypeScript game code (Three.js scenes, audio, timer, puzzles)
  fonts/         Self-hosted Cinzel + EB Garamond (OFL)
public/          Static files copied as-is into dist/
```

Pages hand off with relative links (`archive.html?t0=…`), and the run timer travels in the
query string / `sessionStorage`, so the game works from any static host or sub-path.

## Deploying

`npm run build` outputs a plain static site in `dist/` (relative asset paths via `base: './'`).
Upload it to any static host — GitHub Pages, Netlify, Vercel, Cloudflare Pages, itch.io (zip the
`dist/` folder, HTML5 game) — or serve locally with `npm run preview`.

## The case

You are Captain Daniel Hayes's child, twenty years after his cutter HALCYON vanished in a storm. Each record
answers one question and hands you the clue for the next (`src/client/game/story.ts`):

| Record | Puzzle | Reward → what it unlocks next |
| --- | --- | --- |
| Pier | Keeper's room, Tape 1 | Why you're here: "Start with the names." |
| 1 · The Names | Deduce the ledger code from the scanner's rules | The **Black Ledger**: five names, four of them with a mark (dealt fresh each run) |
| 2 · The Routes | Dad's chart lists the sluice gates by **name**; the gates carry the ledger **marks** | The sea charts: MARIS NOVA, the 2nd of each month, cargo lifted to the Operations Wing |
| 3 · The Evidence | Photographs, two documents and a radio log → NIGHTFALL code → name every face | Reyes called the patrols off and signed the death certificate; a photo dated this month: Dad is alive |
| 4 · The Final Message | Log pages → night-watch hand → the lamp's cipher-word | The word is **REYES**, the one name read in both Record 1 and Record 3; the chamber opens on Daniel |

The **case journal** (J, or the button bottom-left) keeps the current objective, every document, piece of evidence and
audio log, and the open/answered questions. It persists across the records for the tab and resets on Quit or a new run.

## One continuous complex

The four records are joined by walkable routes, not menu cuts (`src/client/game/passage.ts`):

| From → to | Route |
| --- | --- |
| Pier → Record 1 | Oak door into the lighthouse base → keeper's vestibule (collapsed stair, last log entry) → cage service lift down the shaft |
| Record 1 → 2 | B1 service corridor in; out through the **west bulkhead** (sealed until the ledger opens) → Stair B, 4.5 m down → raw-rock tidal tunnel → tidal lock |
| Record 2 → 3 | Cut-stone stair + boardwalk in; out through the **pump-room door** (sealed until the chest opens) → rock fissure → grated catwalk beside the pump mains → Pump Station 3 → freight lift up |
| Record 3 → 4 | Sublevel security corridor in; out through the **Operations Wing lift** (sealed until NIGHTFALL is solved) → B5 stone passage, stair and arch into the undercroft |

Each page is still its own scene. The hand-off happens inside a moving lift/lock: the car keeps moving
while the view fades through black, and the next page opens in the twin car, still arriving. One click
resumes control (browsers need a fresh gesture for pointer lock and audio), then the record's briefing
card appears as before. Routes carry their own stairs (real floor heights), doors with colliders,
flickering lights, drips, fog zones, signage and readable clue notes. Add `?debug` to any page URL to
expose `window.__lp` (camera, colliders, route kit) for testing.

## Camera views

Press **V** (or the button bottom-left) to switch between **first-person** and **third-person** at any time;
the choice carries across records. Both views share the same player, controls, collision, puzzles and
prompts — third-person only renders through a follow camera behind an animated character
(`src/client/game/perspective.ts`). The character model is `public/models/character.glb`
(see `public/models/CREDITS.txt`); if it fails to load, a built-in procedural keeper is used instead.

Pointer lock needs a user click; when a host denies it, the game falls back to drag-to-look.
