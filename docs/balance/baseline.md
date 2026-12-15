# Papercut balance baseline

Made by `npm run balance -- --seed 20261215`. Every number below comes from that seed: running the same
command on any machine writes this file again byte for byte (`npm run balance -- --check` compares).
8,200 standard matches and 2,400 Endless runs, played headless on the real fight code (`src/sim`).
Rates show a 95% range in brackets (Wilson); averages show ± their 95% range. This file measures; it sets no targets.

**Who plays.** Both fighters are the game's own computer fighter, the Endless bot (`src/sim/dummy.ts`) at a set
level, pressing buttons through `step()` like a player. On its own it stops 3.4 m away and only swings from
inside 2.55 m, so two of them never meet; as in the test suite, each also walks in while more than 1.6 m apart.
The Endless bot itself is played exactly as the game plays it (`endlessBot` + `botInput`). These bots never jump,
dash, taunt or riposte on purpose, and they pick heavies 55% of the time, so move counts describe the bots, not players.

## In two minutes

- **Kami vs Sumi:** with the same bot on both sides (level 2), Kami won 49.8% (48.0–51.6) of 3,000 matches; an even split is inside that range.
- **How rounds end:** counter cut on a heavy's wind-up ends 57.1% (56.2–57.9) of 12,373 rounds. Heavy-slash K.O.s 27.3% (26.6–28.1), light-slash K.O.s 14.0% (13.4–14.6).
- **Move mix:** the bots start 0.82 lights per heavy and feint 37.4% (37.1–37.7) of heavies. Live players (scorecard, 75 matches) threw 8.74 lights per heavy and feinted 7.8% of heavies.
- **Length:** a round's fighting lasts a median 18.2 s; a match is 4.12 ± 0.03 rounds and 108.6 ± 1.3 s from first intro to last page turn.
- **Bot levels matter:** level 6 beat level 2 in 74.0% (68.8–78.6) of matches; level 0 beat level 2 in 31.3% (26.3–36.8).
- **Endless** (player bot at level 2, 400 runs): the median run cuts 1 (95% range 0–1) bots; 96.5% (94.2–97.9) of runs end before bot 5. Live: median 3 bots, 31 of 42 runs ended before bot 5.

## Win rate by fighter and by side (level 2 vs level 2, 3,000 matches)

| Fighter | Starts on | Matches won | Rate (95% range) | Rounds won | Round rate (95% range) |
|---|---|---:|---|---:|---|
| Kami (player 1) | left | 1,495 | 49.8% (48.0–51.6) | 6,202 | 50.1% (49.2–51.0) |
| Sumi (player 2) | right | 1,505 | 50.2% (48.4–52.0) | 6,155 | 49.7% (48.9–50.6) |
| Neither (draw round) | | | | 16 | 0.1% (0.1–0.2) |

By side is the same as by fighter here: these bots never jump or dash past each other, so Kami stays on the left
(Sumi stood left of Kami on 0 of 15,064,243 fighting frames). The fighter pick (Kami or Sumi
pieces) only changes the drawing; the fight only knows the seat.

**Mirror check.** 500 pairs of matches played the same two sets of dice once from each side. In 500 of 500
pairs the second match was the first one in a mirror: the other seat won every round, the same way, on the same
frame: 100.0% (99.2–100.0). A fight that favoured a seat would break this.

## Move usage (level 2 vs level 2, 3,000 matches)

| Move | Kami | Sumi | Both | Per match, both (± 95%) |
|---|---:|---:|---:|---|
| Light slashes started | 39,855 | 39,764 | 79,619 | 26.54 ± 0.42 |
| Heavy slashes started | 48,643 | 48,852 | 97,495 | 32.50 ± 0.47 |
| ...of which feinted | 18,214 | 18,226 | 36,440 | 12.15 ± 0.23 |
| Ripostes (a slash after a parry) | 310 | 333 | 643 | 0.21 ± 0.02 |
| Parries made | 1,236 | 1,245 | 2,481 | 0.83 ± 0.04 |
| Blocks made | 36,714 | 36,380 | 73,094 | 24.36 ± 0.44 |
| Counter cuts landed | 3,517 | 3,544 | 7,061 | 2.35 ± 0.04 |
| Blocked heavies that staggered | 17,667 | 18,012 | 35,679 | 11.89 ± 0.23 |
| ...followed by a landed cut | 0 | 0 | 0 | 0.00 ± 0.00 |
| Jumps | 0 | 0 | 0 | 0.00 ± 0.00 |
| Dashes | 0 | 0 | 0 | 0.00 ± 0.00 |

What happened to each slash (both fighters; a feinted heavy is left out of its row):

| Slash | Thrown | Landed | Blocked | Parried | Missed | Clashed | Other* |
|---|---:|---|---|---|---|---|---|
| light | 79,619 | 41.6% (41.2–41.9) | 46.8% (46.4–47.1) | 2.1% (2.1–2.3) | 0.0% (0.0–0.0) | 1.8% (1.7–1.9) | 7.7% (7.6–7.9) |
| heavy | 61,055 | 23.7% (23.4–24.0) | 58.4% (58.0–58.8) | 1.3% (1.2–1.4) | 0.0% (0.0–0.0) | 1.3% (1.2–1.3) | 15.3% (15.1–15.6) |
| riposte | 643 | 73.6% (70.0–76.8) | 26.4% (23.2–30.0) | 0.0% (0.0–0.6) | 0.0% (0.0–0.6) | 0.0% (0.0–0.6) | 0.0% (0.0–0.6) |

*Other: a counter cut (its K.O. is counted under K.O. causes, not as a landed slash), or cut down during the wind-up.

## Round and match length (level 2 vs level 2)

- Rounds: 12,373. Fighting time per round (intro, K.O. and page turn not counted): median 18.2 s (95% range 17.9–18.6), mean 20.3 ± 0.3 s, 10th percentile 2.7 s, 90th 41.0 s. The clock is 60 s.
- Matches (best of 5), first intro to the end: median 107.0 s (95% range 104.9–108.8), mean 108.6 ± 1.3 s, 90th percentile 157.2 s.

| Rounds in the match | Matches | Share (95% range) |
|---:|---:|---|
| 3 | 759 | 25.3% (23.8–26.9) |
| 4 | 1,117 | 37.2% (35.5–39.0) |
| 5 | 1,117 | 37.2% (35.5–39.0) |
| 6 | 6 | 0.2% (0.1–0.4) |
| 7 | 1 | 0.0% (0.0–0.2) |

## How rounds end (level 2 vs level 2, 12,373 rounds)

| Finish | Rounds | Share (95% range) |
|---|---:|---|
| Counter cut on a heavy's wind-up | 7,061 | 57.1% (56.2–57.9) |
| Counter cut after a miss | 0 | 0.0% (0.0–0.0) |
| Heavy slash K.O. | 3,384 | 27.3% (26.6–28.1) |
| Light slash K.O. | 1,729 | 14.0% (13.4–14.6) |
| Riposte K.O. | 99 | 0.8% (0.7–1.0) |
| Time (more health left) | 84 | 0.7% (0.5–0.8) |
| Time, level on health (draw round) | 6 | 0.0% (0.0–0.1) |
| Double K.O. (draw round) | 10 | 0.1% (0.0–0.1) |

## The same numbers at every bot level (same level on both sides)

Both fighters at the same level, 300 matches per level. Level 0 is the practice dummy's brain; Endless bots start at 1.

| Level | Kami wins (95% range) | Rounds per match | Round median (s) | Lights / match | Heavies / match | Feints / match | Parries / match | Most common finish |
|---:|---|---|---:|---|---|---|---|---|
| 0 | 49.3% (43.7–55.0) | 4.14 ± 0.09 | 15.2 | 19.9 ± 1.0 | 24.5 ± 1.1 | 6.8 ± 0.4 | 0.7 ± 0.1 | Heavy slash K.O. 43% (40–46) |
| 1 | 52.0% (46.4–57.6) | 4.04 ± 0.09 | 19.3 | 24.4 ± 1.2 | 29.5 ± 1.4 | 9.5 ± 0.6 | 0.8 ± 0.1 | Counter cut on a heavy's wind-up 50% (48–53) |
| 2 | 51.3% (45.7–56.9) | 4.29 ± 0.09 | 18.4 | 28.5 ± 1.4 | 34.0 ± 1.5 | 12.8 ± 0.7 | 0.9 ± 0.1 | Counter cut on a heavy's wind-up 58% (56–61) |
| 3 | 54.3% (48.7–59.9) | 4.10 ± 0.09 | 15.1 | 27.1 ± 1.4 | 33.2 ± 1.7 | 13.9 ± 0.9 | 3.8 ± 0.3 | Counter cut on a heavy's wind-up 67% (64–69) |
| 4 | 48.0% (42.4–53.6) | 4.11 ± 0.09 | 13.4 | 27.7 ± 1.5 | 32.9 ± 1.7 | 15.5 ± 1.0 | 4.6 ± 0.4 | Counter cut on a heavy's wind-up 72% (70–75) |
| 5 | 46.0% (40.4–51.7) | 4.11 ± 0.08 | 9.9 | 24.8 ± 1.4 | 29.8 ± 1.6 | 14.9 ± 1.0 | 4.8 ± 0.4 | Counter cut on a heavy's wind-up 79% (77–82) |
| 6 | 54.3% (48.7–59.9) | 4.09 ± 0.09 | 6.1 | 19.7 ± 1.1 | 24.0 ± 1.3 | 12.5 ± 0.9 | 3.6 ± 0.3 | Counter cut on a heavy's wind-up 86% (84–88) |

### Each level against level 2

300 matches per row, alternately as Kami and as Sumi. If the bot's levels mean anything, higher levels should win more.

| Level | Matches won against level 2 (95% range) |
|---:|---|
| 0 | 31.3% (26.3–36.8) |
| 1 | 38.7% (33.3–44.3) |
| 2 | 46.7% (41.1–52.3) |
| 3 | 65.0% (59.4–70.2) |
| 4 | 63.3% (57.7–68.6) |
| 5 | 70.3% (64.9–75.2) |
| 6 | 74.0% (68.8–78.6) |

## Endless

The real Endless run (a fresh bot after every K.O., the bot levels up every 5 bots, half a strip back every 5), with
the player played by the same bot at a fixed level. "Bots cut" is the score; the run ends on the bot after that.

| Player bot level | Runs | Bots cut: median (95% range) | Mean | Reached bot 6 or later | Best | How runs most often end |
|---:|---:|---|---|---|---:|---|
| 1 | 400 | 0 (0–1) | 0.81 ± 0.10 | 0.5% (0.1–1.8) | 7 | Counter cut on a heavy's wind-up 49% (44–54) |
| 2 | 400 | 1 (0–1) | 0.94 ± 0.11 | 0.8% (0.3–2.2) | 5 | Counter cut on a heavy's wind-up 48% (43–53) |
| 3 | 400 | 1 (1–1) | 1.10 ± 0.13 | 1.5% (0.7–3.2) | 8 | Counter cut on a heavy's wind-up 62% (57–67) |
| 4 | 400 | 1 (1–1) | 1.31 ± 0.16 | 5.0% (3.3–7.6) | 8 | Counter cut on a heavy's wind-up 67% (62–71) |
| 5 | 400 | 1 (1–1) | 1.38 ± 0.17 | 5.5% (3.7–8.2) | 11 | Counter cut on a heavy's wind-up 76% (71–80) |
| 6 | 400 | 1 (1–1) | 1.42 ± 0.17 | 6.0% (4.1–8.8) | 10 | Counter cut on a heavy's wind-up 82% (78–85) |

Bots cut, player bot at level 2 (400 runs):

```
  0 |  184 ########################################
  1 |  107 #######################
  2 |   73 ################
  3 |   22 #####
  4 |   11 ##
  5 |    3 #
```

## Check it

Fingerprints of every match played (FNV-1a over each match's final `hashState`, in order). A different number
means a different fight somewhere in that section.

| Section | Matches | Fingerprint |
|---|---:|---|
| Level 2 vs 2 | 3,000 | `61e1ae6c` |
| Mirror check | 1,000 | `ceec4c46` |
| Level sweep | 2,100 | `dab2588e` |
| Against level 2 | 2,100 | `72cc1de6` |
| Endless | 2,400 | `0af7553f` |
| Everything | 10,600 | `e7a3ed85` |

To watch one match round by round: `npm run sim -- --seed <n>` (see `docs/balance/README.md`).
