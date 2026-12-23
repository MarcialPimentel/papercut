# Papercut — notes for AI working sessions

Papercut is a simple 3D sword-duel game in a papercraft style, where hits cut and tear paper fighters. It is also Marz's test bed for 3D models, rigging and game feel (TypeScript + Three.js + Rapier, desktop browser, Blender for assets).

## Before building anything

- **`docs/GDD.md` is the source of truth.** Read the relevant sections before any design or code decision, and check every change against its **design pillars**. If a change conflicts with the GDD, raise it rather than silently diverging. Record each design decision in the GDD's Decision Log in the same PR.

## How Marz works

- Marz (the owner) designs and playtests; he does not write code. Claude writes all code, tests and docs.
- Act as a veteran game developer and designer: give honest critique, push back when an idea weakens a pillar, recommend an option, and let Marz make the final call.

## Workflow

- Outline → branch → build → test → PR with plain-language playtest steps → merge on Marz's "merge #N", or a Studio Head proxy merge that passes every check in `_runs/README.md` in the GameDev folder → merge only that PR.
- Never push to `main` directly.
- Every shipped version of the fighter model is listed in `docs/model-versions.md`, with its files saved in `art/fighters/versions/`. A PR that changes the model adds the next version there.
- Any manual step for Marz (e.g. exporting from Blender, GitHub settings) gets click-by-click instructions in `docs/`.

## Commands

- `npm install`, then `npm run dev` (game on http://localhost:5173 plus the rooms server on 8790), `npm test`, `npm run typecheck`, `npm run build`, `npm run sim` (plays one seeded match or Endless run and prints it), `npm run balance` (plays seeded bot-vs-bot batches and writes a report under `docs/balance/`), `npm start` (serves `dist/` and the rooms on 8790), `npm run desktop` / `npm run build:desktop` (the Steam desktop app, see `docs/desktop.md`).
- The fight lives in `src/sim/` and must stay deterministic: only + - * / and comparisons, no `Math.random`, no trig, no wall-clock time. Online play depends on both browsers computing the same fight from the same inputs (`tests/sim.test.ts` and `tests/online.test.ts` check it).
- Saved data goes through `src/store.ts` (localStorage on the web, `settings.json` in the desktop app), never `localStorage` directly. A new `papercut.*` key must be listed as synced (`CLOUD_KEYS` in `desktop/cloud.cjs`) or local-only (`tests/steam.test.ts`). Steamworks (achievements, cloud, rich presence, the app ID) is in `desktop/steam.cjs` and `src/achievements.ts`, see `docs/steam.md`.
- The tutorial lives in `src/tutorial/` (words in `text.ts`). Any change to controls, moves or rules must keep `tests/tutorial.test.ts` passing: a scripted player finishes every step at full speed. Where players get stuck shows on `/stats` (reports from `server/tutorial.ts`).
- **Readability:** every font size in `src/style.css` is written `calc(Npx * var(--text-scale))` (Settings → Text size), and nothing may be told by colour alone (Colour help, `src/readability.ts`; list in `docs/art-direction.md`). `tests/readability-fit.test.ts` opens every screen at 1280x800 in a headless browser; add new screens to `tools/readability/screens.ts`. `npx tsx tools/readability/shots.ts <folder>` takes pictures, also as colour-blind players see them.
- **Feedback and play stats:** the Feedback button (any screen, `src/feedback.ts`) saves notes on the server (`/api/feedback`); anonymous play stats (`src/telemetry.ts`, the event list in `server/events.ts`) go to `/api/events`. Both are read on the private https://papercut.marz.gg/players page (key in `/opt/hub/.env`, `docs/players.md`). Before planning a build, ask Marz to check the feedback inbox there. A new event or field must be added to `server/events.ts`, `docs/players.md` and `docs/privacy.md` together.
- The rooms server re-plays every online fight from the inputs it relays (`server/referee.ts`) and records the stats shown at `/stats`: in Papercut's database on the hub's Postgres when `DATABASE_URL` is set, otherwise in memory.
- Live at https://papercut.marz.gg (hub server shared with Hormigas). Merges to `main` deploy automatically; see `docs/deploy.md`. `/api/health` reports the live build.
