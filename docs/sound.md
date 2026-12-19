# Papercut — Sound

_Added in the sound pass (2026-11-01). Code: `src/audio/`._

Papercut's sound is a mix: **free recordings** (CC0, from Kenney) for clashes, blocks and clicks, **paper recordings Marz picked on Freesound** for cuts, tears and the menus, **two recorded songs** Marz made with Suno (the title screen and every fight but tournaments), and **sounds made in code** for everything else, including the rest of the music. Every sound has a code-made version, so the game always has sound even before (or without) any recordings.

Sound never touches the fight rules (`src/sim/`), so it can't affect online sync.

## What plays when

| Moment | Sound | Notes |
|---|---|---|
| "Round N" banner | Wooden clappers, speeding up (kabuki hyoshigi) | |
| "Cut!" (fight starts) | Taiko drum + clapper | |
| Heavy slash wind-up | A paper fold, the same for a real heavy and a feint | Lets you hear a heavy coming without telling you if it's a feint (#29) |
| Slash comes out | Whoosh (heavy is lower and longer) | |
| Clash (two slashes meet) | Bright double blade ring + paper snap | Its own sound now; used to share the block sound |
| Block | A duller, shorter knock | |
| Parry | A clean high ring + rising chime | |
| Light hit | A short paper cut | A real paper cut recording, a faint blade pass on top |
| Heavy hit / riposte | A paper tear + blade + thump | Two tear recordings, picked at random |
| K.O. | Taiko boom + a long tear | A longer tear than a heavy's, played a little lower |
| Counter cut | The K.O. plus a long blade ring | |
| Jump, dash, landing | Hop, soft thud | The feint's cancel is silent (#29) |
| Last 10 seconds | A wood tick each second, sharper for the last 3 | |
| Time up | A low gong | |
| Round won / lost | A rising / falling pluck | "Won" means you won (seat 0 in practice) |
| Match won / lost | Drum roll + climbing run / a slow fall | |
| Page turn | Paper page | |
| Menu: moving between buttons | A quick newspaper flick | Stick, d-pad, keys or the mouse moving onto a button; at most one every 60 ms, so sweeping the mouse over a list stays quiet |
| Menu: pressing a button | A newspaper page turning | |

Sounds pan left and right with where they happen on the page, and each play varies a little in pitch so repeats don't grate. Big hits briefly lower the music.

## Music

### Recorded songs

Two songs Marz made with Suno (2026-11-03) replace the code-made music where it matters most. The originals (WAV, 48 kHz) are kept outside the repo in `GameDev/_suno/Papercut/`; the game ships trimmed OGG loops in `public/music/`.

| Song | File | Plays on | Tempo | Loop |
|---|---|---|---|---|
| 刀の合戦 (title) | `title.ogg`, 136 s, 2.1 MB | The title screen and main menus | ~141 bpm | Plays from the top once, then loops 66.8 s to 136.4 s. Restarts from the top each time you come back to the menu |
| 祭りの合図 (fight) | `fight.ogg`, 154 s, 2.4 MB | Every fight except tournaments: practice, Endless, online, invite rooms, Ranked | ~131 bpm | Plays from the top once, then loops 57.0 s to 154.2 s. Carries on from round to round within a match, and starts from the top for a new match |

How the songs fit the fight:
- "Round N" still plays the page's code-made drums; the fight song comes in on "Cut!".
- From a K.O. to the next round the music is silent, as before; the song picks up where it stopped.
- A tense round (low strip, last 10 seconds, deciding round) doesn't change a recorded song. The code-made tracks still speed up.
- **Tournaments** keep their festival theme (fights and bracket), and the **back cover** keeps its quiet piece. **Endless** plays the fight song too (Marz expected the new music there); its code-made build-up (below) now only plays if the song can't load. To move any of them to a song, change `songFor()` in `src/audio/music.ts`.
- The song files start downloading as soon as the page opens, before the first click. If a song still isn't ready when it's needed, the music waits silently for up to 6 seconds rather than starting the old code-made track and crossing over (Marz heard the old title music first at launch). Only if it still hasn't arrived, or fails to load, does the code-made track play.

**Licence.** Made by Marz with Suno. Songs made on a paid Suno plan (Pro or Premier) may be used commercially, including in a game sold on Steam; songs made on the free plan may not. Check that the plan was active when each song was made before release. Not CC0, so these files must not be copied into the shared `_audio` library.

**Levels.** Each song plays at a fixed gain (`SONGS` in `src/audio/music.ts`: title 0.7, fight 0.8) so that, at the default music volume, the fight song averages about -35.5 dB like the Dojo track and the title sits just under it. Big hits still duck the music, and the Music slider still sets it.

**Replacing a song.** Put the new WAV in `GameDev/_suno/Papercut/`, then ask Claude to make a loop of it: it finds two points in the song that sound alike (same tempo, level and section), bakes a short crossfade into the file's last beat so the jump back is seamless, encodes OGG (Vorbis, quality 4) and updates `loopStart`/`loopEnd`. `loop-check-*.wav` next to the originals are 16-second clips across each loop's jump, for checking by ear.

### Code-made music

All made in code (`src/audio/music.ts`), from the same paper-theatre band: taiko drums, a small high drum, wooden clappers (a recording), a temple bell (a recording), a plucked bass, a koto-like pluck and a bamboo flute, on Japanese five-note scales. It writes fresh melodies as it goes (a new phrase every eight bars), so no two fights sound quite the same. Each part of the game has its **own track**, so a session never loops one tune (#39).

| Track | Plays on | Feel | Tempo (normal / tense), scale | Lead and extras |
|---|---|---|---|---|
| Menu | Title screen and menus (the fallback until the title song loads) | Bright and eager, "the show is about to start" | 96, yo scale on D | A rolling taiko groove (don, do-don), clappers on the backbeat, a walking bass, a full koto line. A little quieter than the fight tracks, so the first fight still feels like a step up |
| Dojo | Graph Paper Dojo (rounds 1 and 4): its "Round N" drums, and the fight if the song hasn't loaded | Steady, the original track | 100 / 112, miyako-bushi on D | Koto |
| Courtyard | Ruled Courtyard (rounds 2 and 5) | Brighter and lighter | 108 / 120, yo scale on E | Bamboo flute, clappers on the offbeat |
| Grove | Legal Pad Grove (round 3) | Darker and slower | 84 / 96, in-sen scale on A | Sparse koto, a low drone, the temple bell every 4 bars, wind |
| Endless | Every Endless fight | Restless, builds with each bot level (below) | 92 to 112, kumoi scale on C | Koto, then the flute |
| Tournament | Every tournament fight and the bracket screen | Festival drums | 116 / 128 (bracket 90), yo scale on F | Flute and koto together, clappers on the backbeat |
| Back cover | After a match, once the win/lose sting has played | Still and wistful | 64, hirajoshi on A | Koto, the bell, wind |

Within every fight track, the music still follows the fight:

| When | Music |
|---|---|
| "Round N" banner | That page's drums only |
| Fight | The full track |
| Tense (deciding round, either strip at 30% or less, or the last 10 seconds) | Busier drums and faster. A **tournament final** is tense from the first round |
| From a K.O. to the next round | Silent. The next page's track starts with its "Round N" |
| Match over | The win/lose sting, then the back cover track after 4 seconds |

**Endless levels.** The level goes up every 5 bots cut (from bot 11 the computer fighter plays and no longer gets stronger, but the level still counts), and the music adds a layer and 4 beats a minute each level, topping out at level 6:

| Level | Bots cut | Adds |
|---|---|---|
| 1 | 0-4 | Taiko on beats 1 and 3, bass, a sparse koto |
| 2 | 5-9 | High ticks |
| 3 | 10-14 | The high drum on the backbeat |
| 4 | 15-19 | Wooden clappers |
| 5 | 20-24 | Busier taiko; the flute joins the koto |
| 6 | 25+ | Fast ticks and the temple bell |

To change a track: each one is a block in `TRACKS` in `src/audio/music.ts` (scale, key, tempo, which sixteenths each drum plays on, lead instruments, how many melody notes play, bell, wind, drone). `tests/music.test.ts` checks that every page has its own track, tense is faster and busier, and Endless keeps building.

## Volume

The **Sound** button (on the title screen next to "How to play", and top-right during a fight) opens **Music** and **Effects** sliders. The browser remembers them.

## Recordings in the game

21 files in `public/sfx/` from three free Kenney packs (downloaded 2026-11-01), plus 8 paper recordings from Freesound (below). All Kenney packs are CC0 (public domain): no credit is required, but we credit Kenney (www.kenney.nl) anyway. Several files for one sound = one is picked at random each time.

| Sound | Files | Pack | How it's used |
|---|---|---|---|
| Clash | impactMetal_light_000, _001, _003 | Impact Sounds | The hit; a quieter code-made ring adds the sword tail |
| Block | impactPlate_light_000, _002, _003 | Impact Sounds | Slowed a little for heavies |
| Light hit | knifeSlice2 | RPG Audio | Now only a faint blade pass under the paper cut (below); the full light-hit sound if the paper cut is missing |
| Heavy hit, K.O. | knifeSlice2 | RPG Audio | Played slower, quieter, as the blade's edge on top of the paper tears (below), with a code-made thump. The Interface pack's scratch sounds were dropped after the #19 playtest: they squeaked |
| Counter cut | drawKnife3 | RPG Audio | A sword-draw "shing" on top of the K.O. |
| Page turn | bookFlip2, bookFlip3 | RPG Audio | |
| Feint | cloth4 | RPG Audio | |
| Landing | impactSoft_medium_000, _001, _002 | Impact Sounds | |
| Menu buttons | select_002 | Interface Sounds | Only if the newspaper page (below) is missing |
| Last-10-seconds tick | tick_001, tick_002 | Interface Sounds | Higher for the last 3 seconds |
| Round clappers | impactWood_light_000, _002 | Impact Sounds | Sped up, with a code-made crack on top. Also the music's clappers (Courtyard, Tournament, Endless level 4+) |
| Temple bell (music) | impactBell_heavy_000, _001 | Impact Sounds | Grove, the back cover and Endless level 6. Code-made bell if missing |

**Paper recordings from Freesound** (2026-11-03). Marz downloaded these from freesound.org. The originals are kept outside the repo in `GameDev/_freesound/Papercut/`; the game ships trimmed, high-passed (200 Hz, to cut handling rumble) mono OGGs, levelled to match each other.

| Sound | Files | From (original file, part used) | Licence |
|---|---|---|---|
| Light hit | paperCut_000 | ["180081 Paper Tearing 03 SHORT.WAV"](https://freesound.org/people/FST180081/sounds/441804/) by FST180081 (saved as "Short paper cut"): the clean snip at 2.93 s. The two earlier sounds in the file have a pitched buzz (squeak risk) and aren't used | CC BY 4.0 |
| Heavy hit, riposte | paperTear_000, paperTear_001 | ["Tearing Paper 01"](https://freesound.org/people/Aiwha/sounds/496140/) by Aiwha (saved as "Paper tear"; from 0.38 s, 0.36 s long) and ["Paper Tear.MP3"](https://freesound.org/people/FunWithSound/sounds/367684/) by FunWithSound (saved as "paper tear 2"; the first tear, from 0.27 s, 0.42 s long) | CC BY 4.0; CC0 |
| K.O. | paperTearLong_000, paperTearLong_001 | The same two tears, played longer (0.70 s and 0.60 s) | CC BY 4.0; CC0 |
| Menu: move | menuFlick_000, menuFlick_001 | ["Turning newspaper page (SoundAction 281)"](https://freesound.org/people/alexarje/sounds/863259/) by alexarje (saved as "Newspaper turn page"): two short crinkles (1.80 s, 2.73 s) | CC BY 4.0 |
| Menu: press | menuPage_000 | The same newspaper recording: the turn itself (2.33 s, 0.32 s long) | CC BY 4.0 |

Freesound sounds each carry their own licence: CC0 (no credit needed), CC BY (credit the author, the sound's title and the licence where players can see it) or CC BY-NC (**not allowed**: Papercut will be sold on Steam). All four here allow commercial use (checked 2026-11-03). The CC BY credits, with a note that the sounds were trimmed and levelled, are on the **How to play** screen (`index.html`); keep them there, and add the Steam store page's credits when it lists any. Any new CC BY sound gets added to that line.

Still code-made: whooshes, parry, jump/dash hop, taiko drums, the gong, all stings, and all music apart from the two songs, the clappers and the bell.

## Swapping a recording

1. Put the new `.ogg` (or `.mp3`) file in `public/sfx/`.
2. In `src/audio/sounds.ts`, change the file names for that sound in `RECORDINGS`.
3. Add it to the table above with its pack and licence. Only use CC0 or sounds whose licence allows commercial use (CC BY is fine with a credit; CC BY-NC is not).

If a file is missing or won't load, the code-made version plays instead, so a bad file never makes the game silent.
