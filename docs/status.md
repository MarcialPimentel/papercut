# Papercut — Status

_Where the game stands. Short on purpose (studio standard 5). Decisions live in the [GDD Decision Log](GDD.md#decision-log); work in progress lives in [open PRs](https://github.com/MarcialPimentel/papercut/pulls)._

## Milestone

Papercut is an online paper sword-duel game played at papercut.marz.gg, with Ranked, friend duels and tournaments, Endless, Dojo Defense, Training and a guided tutorial; a Windows and Linux desktop app with Steamworks is built on every PR. It goes to Steam first. The roadmap still names Milestone 1, "Feel test", as current ([roadmap.md](roadmap.md)); its "done when" (Marz signs off the feel and the tuned numbers become defaults) is not recorded as met. Milestone 4 is the computer fighter only (no differences or specials). It is built and measured in the sim (`src/cpu/`, report in [balance/baseline.md](balance/baseline.md)) and players meet it in Endless from bot 11 and in Training on Hard (Marz, 12/18). Since 12/28 Milestone 4 also has a story campaign (Marz); a three-fight trial comes first.

## Steam checklist

Scored with `/steam-checker` on 2026-12-15 against main `e57badd` (#91). Overall **6.0 / 10, PLAYTEST-READY**. Release candidate needs every category at 7 or more, or a waiver from Marz (studio standard 8). Lowest first.

| Category | Score | 7+? | Gap behind a score below 7 |
|---|---|---|---|
| Content & Longevity | 5 | Below | One shared move set and two fighters that differ only in looks; three spreads; Endless runs end early (median 3 bots, 31 of 42 runs cut 4 bots or fewer on `/api/stats`). Since scored: the Milestone 4 computer fighter (`src/cpu/`) is in Endless from bot 11 and in Training on Hard. |
| Balance & Difficulty | 5 | Below | Balance & Difficulty: tooling exists (`npm run sim`, `npm run balance`, a seeded baseline in `docs/balance/baseline.md` that reproduces byte for byte and is tested). Baseline, bot vs bot: Kami 49.8% of 3,000 matches (no seat advantage; 500/500 mirror pairs exact), 57% of rounds end on a counter cut on a heavy's wind-up, a match is 4.1 rounds / 109 s, and the Endless bot-player cuts a median of 1 bot. Old bot vs computer fighter vs live (seed 20261215, live `/api/stats` of 2026-12-15): lights per heavy 0.82 vs 8.22 vs 8.74. Feints 37.4% vs 7.5% vs 7.8% of heavies. Fighting time per round (mean) 20.3 s vs 4.8 s vs 9.5 s. Endless median 1 vs 3 vs 3 bots cut. Still missing: target bands (`docs/balance/targets.json`, still Marz's call) and the balance loop that nudges toward them. |
| Core Loop & Mechanics | 6 | Below | The heavy / feint / counter-cut read the GDD centres on barely shows in live matches (`/api/stats`: 4,475 lights, 512 heavies, 40 feints; rounds average 9.5 s). Medium confidence: not played. |
| Game Feel & Feedback | 6 | Below | Hitstop, shake, slash lines, paper sounds and the K.O. camera are in (`src/feel.ts`, `src/render/`), but Milestone 1's feel sign-off isn't recorded. Low confidence: not played. |
| Art & Visual Cohesion | 6 | Below | One consistent papercraft look with key art (#91). The 8 store screenshots and the 34 s trailer are from #56 (2026-11-03, model v3), two model versions behind the game (v5, `docs/model-versions.md`). In `01_hit.png` both fighters wear indigo and cream and read alike. Since scored: checked with model v5 (2026-12-23) and it no longer happens in the game: Kami's coat is cream and Sumi's indigo, one light and one dark even in black and white, though they still share one palette and dark trousers. The store picture still shows v3. |
| Audio | 6 | Below | Recorded paper and blade sounds (29 files in `public/sfx`), two recorded songs plus code-made tracks, separate music and effects volume. Not heard: the mix is unverified. Medium confidence. |
| UI/UX & Onboarding | 6 | Below | Tutorial, remapping, controller menus and Feedback are in. Since scored: Text size (Normal, Large, Larger) and Colour help are in Settings (`src/readability.ts`), and every screen is checked at 1280x800 at each size (`tests/readability-fit.test.ts`); not yet tried on a real Deck or by a colour-blind player. Tutorial reports on `/api/stats`: 2 runs, 1 finished. A name word filter is in (Marz, 12/15): matching names show as "Rogue Ronin" wherever the server sends names and are replaced where they are set; the first hidden name is still matched by hash. |
| Steam & Platform Readiness | 6 | Below | Desktop builds, settings, controller, Steamworks code and store art are in. Still on Valve's test app 480 (`desktop/steam.cjs`), no achievement icons (`docs/steam.md` 2.2), no Steam Deck run on record, screenshots out of date. |
| Tech Architecture & Code Quality | 7 | 7+ | |
| Stability & Performance | 7 | 7+ | |

| Store side | State | Blocker |
|---|---|---|
| Store text | On the hidden page (2026-12-28); draft in `art/store/store-copy.md`; 20 tags | None. |
| Capsules and library art | All sizes in `art/store/capsules/`, `library/`, `logo/`; not uploaded | The logo is too small on the header and main capsules; Marz asked about new ones. |
| Screenshots | Five new ones on the hidden page as a draft (2026-12-28) | Cleared by the Studio Head as proxy; Marz hasn't looked yet. |
| Trailers | Highlights cut re-rendered in #91; 34 s play trailer from #56 | The play trailer shows model v3. On hold until the story and stages settle and a controller test is done. |
| Packaged build | Windows zip and Linux tar.gz built on every push and PR (`.github/workflows/desktop.yml`) | Never installed from Steam. |
| Steamworks app, achievements and cloud | The app exists and is hidden; nothing submitted for review (2026-12-28). Basic info, descriptions, tags, content survey, and the app and shortcut icons are done. Achievements (13), cloud, overlay and rich presence are coded against test app 480 | Put the real app ID in `desktop/steam.cjs`; then achievement setup with 256 px icons, cloud quota and rich presence upload (`docs/steam.md` part 2). A controller test, for the store's controller answers. |
| Music licence | The songs were made with Suno. Marz: "all the suno tracks were on a paid version" (relayed 2026-12-28) | A receipt check for the regular fight song (`fight.ogg`) before the game is sold. |
| Price | Not set | Marz's call. |
| Release date | Not set (April 27 is proposed; Marz hasn't said yes) | Marz's call. |

## Waivers

None recorded.

## Needs a special playtest

- Steam Deck: the Linux build in Game Mode (`docs/desktop.md`), controller only, frame rate and which Text size (Settings) reads best on the small screen.
- Two PCs on one Steam account: Steam Cloud carries name, rating, best run and controls (`docs/steam.md` part 1, step 7).

## Open PRs

[github.com/MarcialPimentel/papercut/pulls](https://github.com/MarcialPimentel/papercut/pulls)
