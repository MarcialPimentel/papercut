# Balance sim

Papercut's fight can be played headless, bot against bot, thousands of times a minute, on the real fight code
(`src/sim`, no renderer, no browser). This is the measuring half of studio standard 1. It changes no game numbers.

## What's here

| File | What it is |
|---|---|
| `baseline.md` | The baseline report: about 10,000 matches and Endless runs with the old bot from seed 20261215 (read "In two minutes" first), then the computer fighter next to the old bot and live play ("Computer fighter", at the end). |
| `.gitattributes` | Keeps the report's line endings the same on every OS, so the byte-for-byte check holds. |
| `../../tools/balance/` | The sim (`match.ts`), the report (`report.ts`, `stats.ts`) and the two commands below. |
| `../../src/cpu/` | The computer fighter (`cpu.ts`) and every number it plays by (`profile.ts`). |
| `../../tests/cpu.test.ts` | Proves the computer fighter is repeatable, fair to both seats, blind to its rival's buttons for a reaction time, and kept out of `src/sim` (the fight version doesn't move). |
| `../../tests/balance.test.ts` | Proves the same seed gives the same numbers and a different seed plays different matches, and that `baseline.md` is exactly what its seed writes today. |

## Commands

- `npm run balance` plays everything and rewrites `docs/balance/baseline.md` (about 90 s on a laptop).
- `npm run balance -- --check` plays it all again and compares with the file: `SAME` or `DIFFERENT` (exit code 1)
  with the first line that differs.
- `npm run balance -- --seed 42 --out some-file.md` uses another seed. `--quick` plays a small set in a couple of
  seconds and prints it.
- `npm run sim -- --seed 42` plays one match and prints it round by round (who won each round and how, and each
  fighter's moves). `--level 4`, `--sumi-level 1`, `--matches 10`, and `--endless` for an Endless run.
- `npm run sim -- --cpu --seed 42` plays the computer fighter against itself; add `--endless` for an Endless run with
  it as the player, or `--sumi-level 6` to have it face the old bot at level 6.

## Who plays

The old bot's sections: both sides are the game's own Endless bot
(`src/sim/dummy.ts`) at a set level, pressing buttons through `step()` like a player. On its own it stops 3.4 m
away and never comes close enough to swing, so, as in the test suite, it also walks in while more than 1.6 m apart.
Endless runs use the real Endless bot exactly as the game does (`endlessBot` + `botInput`), with the player played
by the same bot at a fixed level; a test checks the server's own re-play of those runs gives the same score.

These bots never jump, dash or taunt, throw heavies 55% of the time and don't follow up a stagger, so the move
mix describes the bots, not players. Use the report to compare one version of the rules with another, and to
spot what the rules allow (for example, a seat advantage), not as a forecast of what players will do.

## The computer fighter

`src/cpu/` is the Milestone 4 computer fighter, built in the sim first. In the game it is the Endless bot from bot 11 on
(`src/cpu/endless.ts`, which the leaderboard server re-plays runs with) and Training's Hard (`src/training-bots.ts`),
so changing its numbers changes both. It is meant to play
like a person: it sees only what's on screen, its view of its rival is a reaction time old (0.22 s), and it reads move
timings and reach from `src/sim/rules.ts`, so it follows the moves when they change. It lives outside `src/sim` so
the online fight version doesn't change.

The report's "Computer fighter" section puts the old bot, the computer fighter and live play (`/api/stats`, numbers
frozen in `report.ts` with the date they were fetched) side by side, with 95% ranges. Only two numbers were fitted to
live play: the share of attacks that are heavies and the share of heavies it feints. Everything else in that table
comes out of how it plays; its section says which is which, and which rows are still far from live.

To change it: edit `src/cpu/profile.ts`, look with `npm run balance -- --quick --seed 1` (never the report's seed,
which stays fresh for checking), then run `npm run balance` and commit the new `baseline.md`.

## Changing the report

Any change to the fight (`src/sim`) or to these tools changes the numbers. Run `npm run balance` in the same PR
and commit the new `baseline.md`; the test fails until you do. The PR shows the before and after in its diff.

## Not built yet

- **Target bands** (`docs/balance/targets.json`): what counts as good numbers is Marz's call. The computer fighter
  section reports distance from live play, not a pass or fail.
- **The balance loop** (`npm run balance` nudging allowed settings until the bands are met, then proposing them in
  `docs/balance/loop.md`): it plugs in on top of `playAll()` in `tools/balance/report.ts` once there are targets.
- Trying tuning-panel changes in the sim (the panel's "Copy" JSON as input).
