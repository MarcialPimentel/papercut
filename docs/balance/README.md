# Balance sim

Papercut's fight can be played headless, bot against bot, thousands of times a minute, on the real fight code
(`src/sim`, no renderer, no browser). This is the measuring half of studio standard 1. It changes no game numbers.

## What's here

| File | What it is |
|---|---|
| `baseline.md` | The baseline report: about 10,000 matches and Endless runs from seed 20261215. Read "In two minutes" first. |
| `.gitattributes` | Keeps the report's line endings the same on every OS, so the byte-for-byte check holds. |
| `../../tools/balance/` | The sim (`match.ts`), the report (`report.ts`, `stats.ts`) and the two commands below. |
| `../../tests/balance.test.ts` | Proves the same seed gives the same numbers and a different seed plays different matches, and that `baseline.md` is exactly what its seed writes today. |

## Commands

- `npm run balance` plays everything and rewrites `docs/balance/baseline.md` (about 35 s on a laptop).
- `npm run balance -- --check` plays it all again and compares with the file: `SAME` or `DIFFERENT` (exit code 1)
  with the first line that differs.
- `npm run balance -- --seed 42 --out some-file.md` uses another seed. `--quick` plays a small set in a couple of
  seconds and prints it.
- `npm run sim -- --seed 42` plays one match and prints it round by round (who won each round and how, and each
  fighter's moves). `--level 4`, `--sumi-level 1`, `--matches 10`, and `--endless` for an Endless run.

## Who plays

There is no full computer fighter yet (GDD: it comes in Milestone 4). Both sides are the game's own Endless bot
(`src/sim/dummy.ts`) at a set level, pressing buttons through `step()` like a player. On its own it stops 3.4 m
away and never comes close enough to swing, so, as in the test suite, it also walks in while more than 1.6 m apart.
Endless runs use the real Endless bot exactly as the game does (`endlessBot` + `botInput`), with the player played
by the same bot at a fixed level; a test checks the server's own re-play of those runs gives the same score.

These bots never jump, dash or taunt, throw heavies 55% of the time and don't follow up a stagger, so the move
mix describes the bots, not players. Use the report to compare one version of the rules with another, and to
spot what the rules allow (for example, a seat advantage), not as a forecast of what players will do.

## Changing the report

Any change to the fight (`src/sim`) or to these tools changes the numbers. Run `npm run balance` in the same PR
and commit the new `baseline.md`; the test fails until you do. The PR shows the before and after in its diff.

## Not built yet

- **Target bands** (`docs/balance/targets.json`): what counts as good numbers is Marz's call.
- **The balance loop** (`npm run balance` nudging allowed settings until the bands are met, then proposing them in
  `docs/balance/loop.md`): it plugs in on top of `playAll()` in `tools/balance/report.ts` once there are targets.
- Trying tuning-panel changes in the sim (the panel's "Copy" JSON as input).
