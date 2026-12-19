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

The real Endless run (a fresh bot after every K.O., the bot levels up every 5 bots, half a strip back every 5),
from bot 11 on the computer fighter (`src/cpu`) in place of the levelled bot, and
the player played by the old bot at a fixed level. "Bots cut" is the score; the run ends on the bot after that.

| Player bot level | Runs | Bots cut: median (95% range) | Mean | Reached bot 6 or later | Best | How runs most often end |
|---:|---:|---|---|---|---:|---|
| 1 | 400 | 0 (0–1) | 0.81 ± 0.10 | 0.5% (0.1–1.8) | 7 | Counter cut on a heavy's wind-up 49% (44–54) |
| 2 | 400 | 1 (0–1) | 0.94 ± 0.11 | 0.8% (0.3–2.2) | 5 | Counter cut on a heavy's wind-up 48% (43–53) |
| 3 | 400 | 1 (1–1) | 1.10 ± 0.13 | 1.5% (0.7–3.2) | 8 | Counter cut on a heavy's wind-up 62% (57–67) |
| 4 | 400 | 1 (1–1) | 1.31 ± 0.16 | 5.0% (3.3–7.6) | 8 | Counter cut on a heavy's wind-up 67% (62–71) |
| 5 | 400 | 1 (1–1) | 1.37 ± 0.17 | 5.5% (3.7–8.2) | 10 | Counter cut on a heavy's wind-up 76% (71–80) |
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
| Endless | 2,400 | `da2a78f7` |
| Everything | 10,600 | `5a45e86d` |

To watch one match round by round: `npm run sim -- --seed <n>` (see `docs/balance/README.md`).

## Computer fighter

The computer fighter (`src/cpu/cpu.ts`, every number it plays by in `src/cpu/profile.ts`) is meant to play like a
person, not like the Endless bot. It sees only what a player sees (both fighters, their guards and wind-ups, health,
the clock), and its view of its rival is 220 ms old: a person's reaction time. Its dice come only from its seed.
In the game it is the Endless bot from bot 11 on (`src/cpu/endless.ts`) and Training on Hard.
Here it plays itself (standard rules, best of 5), the Endless
bot as the player, and the old bot. The old bot column is the bot in the sections above: level 2 against itself and,
in Endless, level 2 as the player.

**Live play** is `/api/stats` on papercut.marz.gg as fetched 2026-12-15 22:02 UTC (build c8d06eb): 75 matches, 301 rounds and
42 Endless runs, all from a handful of players. That sample is small and its ranges are wide.

**Fitted or emerged.** Only two numbers were set by looking at live play: the share of attacks that are heavies and
the share of heavies it feints (the two "fitted" rows). Everything else, round length, how rounds end, Endless
depth and fairness included, comes out of how it plays. The two fitted numbers were set on other master seeds (1, 2
and 3), never on this report's seed (20261215). One behaviour, throwing a heavy only from outside a light's reach, was
added after the tuning seeds showed far too many counter cuts on wind-ups; it uses the rule's plain value (0 m), not a sweep.

| Row | Old bot | Computer fighter | Live | Closer to live than the old bot? | Fitted or emerged |
|---|---|---|---|---|---|
| Lights per heavy (both seats) | 0.82 (0.81–0.82) | 8.22 (8.09–8.35) | 8.74 (7.94–9.54)† | yes | fitted |
| Feints, share of heavies | 37.4% (37.1–37.7) | 7.5% (7.1–7.9) | 7.8% (5.8–10.5)† | yes | fitted |
| Fighting time per round, mean (s) | 20.3 (20.0–20.5) | 4.8 (4.8–4.9) | 9.5 (range not recorded live) | yes | emerged |
| Fighting time per round, median (s) | 18.2 (17.9–18.6) | 4.6 (4.5–4.7) | not recorded live | – | emerged |
| Rounds per match (best of 5) | 4.12 (4.10–4.15) | 4.13 (4.10–4.15) | 4.01 (range not recorded live) | **no** | emerged |
| Rounds ending on a counter cut on a heavy's wind-up | 57.1% (56.2–57.9) | 48.2% (47.3–49.1) | 22.6% (18.2–27.6)† | yes | emerged |
| Rounds ending on a counter cut after a miss | 0.0% (0.0–0.0) | 16.5% (15.8–17.1) | 4.3% (2.5–7.2)† | **no** | emerged |
| Rounds ending on a slash K.O. (light, heavy or riposte) | 42.1% (41.3–43.0) | 35.2% (34.4–36.1) | 72.8% (67.5–77.5)† | **no** | emerged |
| Rounds ending on time | 0.7% (0.6–0.9) | 0.0% (0.0–0.0) | 0.0% (0.0–1.3)† | yes | emerged |
| Rounds ending in a double K.O. | 0.1% (0.0–0.1) | 0.1% (0.1–0.2) | 0.3% (0.1–1.9)† | same | emerged |
| Endless: bots cut, median | 1 (0–1) | 3 (3–4) | 3 (somewhere in 0–4)‡ | yes | emerged |
| Endless: runs that cut 4 bots or fewer | 99.3% (97.8–99.7) | 65.0% (60.2–69.5) | 73.8% (58.9–84.7) | yes | emerged |
| Matches won by Kami (left seat) | 49.8% (48.0–51.6) | 51.6% (49.8–53.4) | 40.0% (29.7–51.3) | judged against 50%: old bot even, computer fighter even, live even | emerged |
| Mirror pairs that play out exactly mirrored | 500 of 500 | 500 of 500 | – | – | emerged |
| Per player per match: lights | 13.27 (13.06–13.48) | 26.22 (25.87–26.58) | 29.83 | yes | emerged |
| Per player per match: heavies | 16.25 (16.02–16.48) | 3.19 (3.15–3.23) | 3.41 | yes | emerged |
| Per player per match: ripostes | 0.11 (0.10–0.12) | 0.22 (0.21–0.23) | 2.29 | yes | emerged |
| Per player per match: parries | 0.41 (0.40–0.43) | 0.22 (0.21–0.23) | 2.42 | **no** | emerged |
| Per player per match: blocks | 12.18 (11.96–12.40) | 1.57 (1.53–1.61) | 2.86 | yes | emerged |
| Per player per match: jumps | 0.00 (0.00–0.00) | 0.46 (0.44–0.47) | 1.09 | yes | emerged |
| Per player per match: dashes | 0.00 (0.00–0.00) | 1.44 (1.41–1.47) | 8.07 | yes | emerged |
| Light slashes that land | 41.6% (41.2–41.9) | 39.6% (39.4–39.9) | 34.2% (32.8–35.6)† | yes | emerged |
| Light slashes that miss | 0.0% (0.0–0.0) | 30.1% (29.8–30.3) | 33.8% (32.5–35.2)† | yes | emerged |
| Heavy slashes that miss (feints left out) | 0.0% (0.0–0.0) | 15.3% (14.8–15.8) | 47.2% (42.8–51.8)† | yes | emerged |

Closer to live than the old bot on 16 of 21 rows that have all three numbers. Ranges are 95%. The
lights-per-heavy range treats each match as one sample. Standard matches: 3,000 old bot, 3,000 computer fighter.
Endless runs: 400 old bot, 400 computer fighter.

† Counting noise only. The live totals pool every match from a few players and the page keeps no per-match counts,
so the true live range is wider than shown.

‡ The live page keeps Endless runs in buckets of five (0–4, 5–9, …) and its median is the upper middle run; with 31
of 42 runs in 0–4, a 95% range for the median lies somewhere inside 0–4. The summary at the top compares "before
bot 5" (3 bots or fewer cut) with the live 31 of 42, which counts runs that cut 4 or fewer; this table uses the live
page's own cut-off for every column.

### How rounds end, every finish

| Finish | Old bot (12,373 rounds) | Computer fighter (12,380 rounds) |
|---|---|---|
| Counter cut on a heavy's wind-up | 57.1% (56.2–57.9) | 48.2% (47.3–49.1) |
| Counter cut after a miss | 0.0% (0.0–0.0) | 16.5% (15.8–17.1) |
| Heavy slash K.O. | 27.3% (26.6–28.1) | 9.7% (9.2–10.2) |
| Light slash K.O. | 14.0% (13.4–14.6) | 23.7% (22.9–24.4) |
| Riposte K.O. | 0.8% (0.7–1.0) | 1.8% (1.6–2.1) |
| Time (more health left) | 0.7% (0.5–0.8) | 0.0% (0.0–0.0) |
| Time, level on health (draw round) | 0.0% (0.0–0.1) | 0.0% (0.0–0.0) |
| Double K.O. (draw round) | 0.1% (0.0–0.1) | 0.1% (0.1–0.2) |

Live play only splits rounds into K.O., counter cut on a wind-up, counter cut after a miss, time and double K.O.

### Against the old bot

300 matches per level, the computer fighter alternately as Kami and as Sumi. Not tuned for: this only shows where it sits.

| Old bot level | Computer fighter won (95% range) |
|---:|---|
| 0 | 99.3% (97.6–99.8) |
| 2 | 100.0% (98.7–100.0) |
| 6 | 90.7% (86.8–93.5) |

### Endless, computer fighter as the player (400 runs)

Mean 4.02 ± 0.31 bots cut, best 14. Bots cut:

```
  0 |   43 ############################
  1 |   61 ########################################
  2 |   51 #################################
  3 |   59 #######################################
  4 |   46 ##############################
  5 |   16 ##########
  6 |   30 ####################
  7 |   28 ##################
  8 |   19 ############
  9 |   14 #########
 10 |   20 #############
 11 |    9 ######
 12 |    2 #
 13 |    0 
 14 |    2 #
```

### Check the computer fighter's numbers

| Section | Matches | Fingerprint |
|---|---:|---|
| Computer fighter vs itself | 3,000 | `6038db5b` |
| Computer fighter mirror check | 1,000 | `28aa972a` |
| Computer fighter in Endless | 400 | `ddf7bdfb` |
| Computer fighter vs the old bot | 900 | `15c3b8c9` |
| Everything above | 5,300 | `a43f447a` |

To watch it: `npm run sim -- --cpu --seed <n>` (one match round by round), `--endless` for an Endless run, and
`--sumi-level <L>` to have it face the old bot.
