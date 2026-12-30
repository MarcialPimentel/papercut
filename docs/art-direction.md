# Papercut — Art direction (v4: mouse-driven paper fighting game)
_v4, 2026-11-01. v1 (2026-10-30) was a flat side-view look; v2 made it 3D with a run-across-the-pages match; v3 made it a weapon fighting game; v4 moves the fighting to the mouse and adds feint and riposte. Decisions are logged in the [GDD](GDD.md)._

Playable mock-up: [art/papercut-mockup.html](art/papercut-mockup.html) (open it in a desktop browser). Kami with the mouse against Sumi as a practice dummy (two players on one PC is out of scope; PvP is online). It's a look test: timings and damage are placeholders that Milestone 1 tunes.

## The short version
- **World:** the Notebook Dojo. A pop-up feudal Japan made of stationery, as a real 3D book open on a desk. Each round is fought on a different spread.
- **Fighters:** papercraft samurai, like cardboard puppets assembled from overlapping cut construction paper (since 2026-11-02, from Marz's art direction and Blender model guide). Flat, angular, layered pieces with a thick ink line round every piece and a thin cream rim round the figure; the body faces the camera, the head is in profile toward the rival. Animation is rigid stop-motion: pieces turn on pivots and snap between held key poses.
- **The red rule:** paper is red inside. Red only appears where paper is cut: slash marks, the K.O. split's cut edge, the health strip's cut edge.
- **The fight:** the cursor sets your guard (above the waist high, below low), left click light, right click heavy, feint, parry into riposte, jump, dash. Catch the rival mid-heavy or after a miss and it's a counter cut: instant K.O.
- **Technology:** Three.js, no new stack. Moves as data on a fixed 60-frame clock, ready for rollback online. Rapier for the falling halves.
- **Making the art:** the samurai is modelled in Blender to Marz's model guide (`art/fighters/samurai.blend`; guide in [blender-pipeline.md](blender-pipeline.md)). The game adds the ink lines, the cream rim, the red inside and the cut marks.

References Marz shared (inspiration only, nothing copied): Samurai Shodown (heavy-hit weapon fighting), Chivalry (mouse swordplay, feints, ripostes), Kartana (white/red folded blade), the Samurai Jack poster (flat angular shapes, thin lines), Paper Mario (white sticker border), ruled and graph paper, a marble composition notebook, South Park's cut-paper look. The counter cut, the guard stance and the paper damage are ours.

## How a fight works
| Move | Speed | Effect | Risk |
|---|---|---|---|
| Light slash (left click) | Fast wind-up, short recovery | 10 of 80 health (an eighth of the strip), a thin red cut | Safe if blocked; a miss leaves a short opening |
| Heavy slash (right click) | Slow wind-up, long recovery | 35 of 80 health (almost half the strip), a wide cut across two parts; chips 3 through a block | While it winds up, any hit is a counter cut |
| Feint (left click or Q mid wind-up) | Cancels a heavy, back to guard fast | Baits a counter-cut attempt | Only before the swing is nearly out |
| Guard (cursor height) | Instant, works while walking | Blocks slashes at that height | Wrong height: you're cut |
| Parry, then riposte | Flick the cursor to the right height at the last moment | Attacker staggers; your next slash is a riposte (light speed, heavy damage, a lunge, can't be parried) | Too early is a block, too late is a hit |
| Jump (Space or W) | A paper hop | Low slashes pass under; air slashes cut high | High slashes still hit (nobody can block mid-air); landing after an air slash leaves you stuck for a moment |
| Dash / backdash (double-tap) | Quick | Get in, get out | Committed for a moment |
| Counter cut | Any hit at the right moment | Instant K.O. and split | Only on a heavy's wind-up or after a miss; two lights trading just do normal damage |

**Rounds:** 60 seconds; a K.O. or the most strip left at time wins; a tie replays. Best of 5 by default (a custom room or tournament can pick best of 1, 3, 5 or 7, endless rounds, other health and timers; the GDD has the details). Between rounds everything folds flat and the page turns: Graph Paper Dojo, Ruled Courtyard, Legal Pad Grove, then round again. The match winner stands alone on the marble back cover. Endless mode stays on one page: each new bot steps in beside you.

**Depth:** spacing at the tip of your light slash, reading the guard, feinting a heavy to bait their counter cut, parrying a predictable swing into a riposte, jumping a low, and the clock pressing on whoever is behind. Every round can turn on one greedy swing.

## HUD
- **Health strip:** a strip of graph paper per fighter; each hit slices a piece off its inner end, which falls away. The cut end is a red edge. No numbers.
- **Clock:** a paper tag counting down the round (60 seconds by default; ∞ when a room has no timer).
- **Round markers:** one paper diamond per round needed to win (three by default), filled red for each round won. With endless rounds, and in Endless mode, a small paper counter replaces them ("Bots cut", the bot's level).
- **Banners:** red paper banners for "Round 1", "Cut!", round winner and match winner.
- **Stickers:** "Block", "Clash", "Parry", "Feint", "Riposte", "Cut", "Counter cut".
- **Touch buttons** appear only on screens without a mouse. The cursor is a crosshair over the stage; during a fight the mouse is locked to the game and the game draws its own ink-and-red crosshair.
- Menus and HUD stay flat paper; only the world is 3D.
- **Endings:** nothing covers the winner. Result banners sit under the fighters' feet (calls like "Round 2" stay in the middle), and a K.O. leaves a red, ink-edged brush slash behind the fighters, like the cut through the logo. `tests/endings-fit.test.ts` checks it.

## Fighters: papercraft samurai
_Since 2026-11-02, from Marz's art-direction brief ("Stylized 2D Papercraft"), his character sheet and his "Japanese Swordfighter – Blender Model Guide". Earlier previews on the way there: animation styles https://claude.ai/artifact/XhTD4K59tCYokVW3139tst (he picked pose snaps), outline swatches https://claude.ai/artifact/JPJvyT9A9TX2djjnJQJoHc (bold ink), the mock-up tests https://claude.ai/artifact/1yDXZixrykY63xYeAsQuBd._

**The brief, in short.** Flat, geometric construction-paper cutouts (inspired by Paper Mario, South Park, Mr. Game & Watch, Samurai Jack and Kartana's silhouette). Characters are paper puppets built from overlapping pieces of coloured card: simple angular shapes, bold slightly exaggerated silhouettes, big triangular and trapezoidal kimono and hakama panels, minimal faces. Thick consistent dark outlines, a limited muted high-contrast palette, solid fills, subtle paper grain, optional thin off-white borders. Depth from overlap, not volume. Animation like stop-motion puppetry: pieces rotate on fixed pivots, discrete poses with few in-betweens, instant snaps, exaggerated anticipation; no deformation or cloth simulation. *"If it cannot be recreated by cutting colored paper into shapes, stacking those shapes, and rotating them around simple joints, it does not belong in this art style."*

**The model** (exact numbers in [blender-pipeline.md](blender-pipeline.md)): 4.00 units tall, 2.80 wide, 0.40 deep; head 0.90, torso 1.00, belt 0.40, hakama 1.50, feet 0.20. About 18 stacked sheets. Since model v7 the body stands side-on, facing the rival. A rig of pivots: root > torso > head, straight arms on the shoulders that slide out to the fists, the sword on the right hand, the hakama halves on the hips. About 280 triangles.

**The look:** a cream inner kimono with a crossed collar, a cream obi with a knot and tails, an indigo outer robe with wide cream lapels and cream waves at the hem, big flared sleeves with a blossom crest and cream waves, two-tone indigo hakama, black feet, a big profile head (cream face, wedge nose, slash eye) under a black hair block with a tall topknot and gold tie, and a long katana with a gold-wrapped hilt and black guard.

**The paper (since model v7):** Marz's reference is `art/fighters/reference/marz-paper.webp`: embossed handmade paper, strongest on deep colours; black areas are black card, not flat ink; every sheet throws a soft shadow on the one below; one even black line and a wide cream rim go round the whole figure.

**Kami and Sumi:** the same robes inverted, and different outlines (#37, Marz's picks 2026-11-02). Kami wears indigo over cream, with the topknot and wide hanging sleeves. Sumi wears cream over indigo (indigo prints), long hair worn down (no topknot), and narrower hanging sleeves, banded with a cord in the kimono colour (never red: red is for cuts). With player looks (#38), player 1 always wears Kami's pieces and player 2 Sumi's, whatever colours they pick. One rig and piece list: pieces named `kami_...` / `sumi_...` in the Blender file are worn by that fighter only ([blender-pipeline.md](blender-pipeline.md), step 7). Hakama and gold stay the same.

**Player looks (since 2026-11-02, #38):** on the "Your fighter" screen each player picks a colour set worn as a dark or light robe, an outfit print and a sword style; the data is in `src/render/looks.ts`.

| Choice | Options | What changes |
|---|---|---|
| Fighter | Kami (topknot, wide sleeves) or Sumi (long hair, tied-back sleeves), picked at the top of the screen | `kami_` / `sumi_` pieces |
| Colours | Indigo (Kami's), Kraft, Sumi ink, Pine, Graph blue, Plum, Oxblood, Matcha (leaf green over cream), Wisteria (soft violet over pale lilac); each dark (robe over trim) or light (swapped) | `robe`, `kimono`, `hakama`, `hakamaDark` roles |
| Outfit | Waves (the model's waves and sleeve crests), Stripes, Cranes (folded cranes flying up the coat), Checker (a checkerboard rising from the hems), Sheet music (staves with notes), Plain (hem band only) | The robe's and sleeves' prints, never the paper outline |
| Sword | Katana (the model's), Folded (white paper blade with a centre fold), Bokken (kraft wood, no guard), Hamon (steel with an ink temper line, square guard) | Blade, guard, grip and wrap colours, the guard's shape and a blade print; the blade outline (and reach) never changes |

Cranes, Checker and Sheet music (2026-12-23) are drawn in code (`MOTIFS` in `looks.ts`). A new print must be one that belongs on paper, use only the set's other robe colour, and cover under a quarter of the coat, so dark robes stay dark and light ones light (`tests/looks.test.ts` checks it).

![New looks](art/looks/new-looks.jpg)

**Rank belts (since 2026-12-23):** tied over the model's plain sash and under the coat, so the knot and tails show in the coat's opening. Drawn in code (`src/render/belts.ts`), no new Blender pieces, and all inside the coat, so the outline never changes. The server picks the belt, never the player.

![Rank belts](art/belts/belts.jpg)

| Belt | Paper | Tell it apart by |
|---|---|---|
| Unplaced | Kraft string | Thin, a small bow |
| Tissue | White, one fold line | Narrow, one short tail |
| Newsprint | Grey with lines of type | Two slanted tails, stripes across |
| Cardstock | Brown corrugated card | Square buckle, two blunt tails with bars |
| Washi | Teal with pale diamonds | Bow, two pointed tails |
| Gold Leaf | Black with flecks of gold leaf, gold edges | Gold bow, the longest tails |

Pictures of any look or belt from the real game: `node tools/looks/shots.mjs`. A real online fight in two hidden browsers, to check both show the same fighters: `npx tsx tools/looks/online.ts`. How to use each is at the top of its file.

**Every page (2026-12-24):** `tests/pages.test.ts` works out how every colour set, print and belt really looks in the light of each page (Graph, Ruled, Legal pad, Back cover) and checks three things: one coat is clearly the lighter one (every print but Stripes), a cut's red stands out from everything it can cross, and each belt's print shows. Page lights are in `src/render/pages.ts`. Pictures of any page: `node tools/looks/pages.mjs`. The back cover's moonlight was raised by half and made a little less blue because Graph blue and Wisteria coats came too close to pale ones there; keep it at least this bright.

![Looks on all four pages](art/looks/four-pages.jpg)

![Belts on all four pages](art/belts/four-pages.jpg)

Rules: no bright red, pink, orange or yellow in any look (red is for cuts, yellow for tells). The one exception is Oxblood (`#5C2328`), a dark brown-red about half as bright as a cut (`#D7262E`) and duller than the paper's red inside, so a fresh slash still pops on it; any other red must stay that dark (checked by `tests/looks.test.ts`); blades stay pale so the guard reads from the blade; one fighter always wears a dark robe and the other a light one (on a tie player 2 flips), so who's who reads at a glance. Default player 1 is still Kami (Indigo dark) and player 2 Sumi (Indigo light). New colour sets, prints or swords are a few lines of data in `looks.ts`; new shapes (a hat, armour) need new pieces in the Blender model.

**In the game:** a thick ink line round every paper piece (seen wherever it overlaps paper behind it), a thin cream rim round the whole figure, the sword outlined on its own. Hits cut a red slash through every piece the blade crosses. The K.O. cuts every piece along the blade; each half keeps its outline, shows a thin red edge, and falls as paper physics. A fighter facing left is drawn mirrored. Poses snap like stop-motion (one in-between at most); turning around, the cut-out flips through edge-on.

**Readability:** the blade angle shows the guard (high points up at the rival's head, low points down), the robe colours show who's who, and the outline holds the figure against any paper.

**Colour help (Settings, off by default, since 2026-12-23).** The palette and the red rule stay; what red, green or yellow says on its own also gets a shape:

| What | Everyone sees | With Colour help |
|---|---|---|
| Slash that cut someone / slash that missed | A thin red line / a thin ink line | The cut's line is broad and double, white down the middle; the miss stays thin |
| Cuts on a robe | A red slash | The slash gets a torn white paper edge, so it shows on dark, Pine and Kraft robes |
| Hitbox view (H): fine / stunned / open to a counter cut | Green / gold / red box | Empty box / one diagonal / crossed out; a slash still winding up is dashed |
| Dojo Defense track: the page you're on, the two covers | Red cell, grey cells | A dot in the cell, hatched cells |
| Your own name in the bracket and on leaderboards | Red text, yellow row | A small arrow in front of it |
| The picked button on a controller | Red ring | A double ink ring on yellow |

Already fine without it, because a word, shape or brightness step carries it: Block / Parry / Clash / Feint stickers, the health strip, round diamonds, the dummy's glint (an outlined star) and dark robe against light robe.

Deviation from the brief, on purpose: the red sun in Marz's character sheet stays yellow in the game, because red is only for cuts.

## Setting and names
| Thing | Name | Notes |
|---|---|---|
| Player 1 | **Kami** | 紙, "paper". White gi and hakama, indigo sash and grip |
| Player 2 / practice dummy | **Sumi** | 墨, "ink". Black hakama, gold sash |
| Story rival | **Nori** | 糊, "glue". A glue bottle's cap, paste running down the robe |
| Story rival | **Hasami** | 鋏, "scissors". A crest of open scissors, dashed cut lines |
| Story, last page | Kami or Sumi | A helmet folded from paper, handwriting all over the robe |
| Round 1 | **Graph Paper Dojo** | A hall still being drafted: ruler posts and beam, graph-paper screens, pencils on the practice-sword rack, paper mountains and a legal-yellow sun through the open front |
| Round 2 | **Ruled Courtyard** | A three-floor castle keep, lined-paper walls with punched holes to shoot through, pines, divider-tab flags on pencil poles |
| Round 3 | **Legal Pad Grove** | Morning mist in a bamboo grove, pale at the back and dark olive at the front, a hut at the end of the path, falling leaves |
| Match win | **The back cover** | Night: a big paper moon, a calm indigo sky, strings of lanterns; the marble speckle keeps to the floor and hills |

**How a stage is built (since 2026-12-28, `src/render/stage.ts`):** a painted backdrop, then three rows of flat cut card with an ink edge. Far rows are pale and near rows dark. Something to look at stands near the middle, busy detail keeps to the sides so blades read clearly, and a few small pieces move (still when the player asks for less motion). Pictures of every page: `node tools/stages/shots.mjs <folder> 0,1,2,3`.

**Paper on the maps (since 2026-12-30):** every scenery material goes through `pressGrain` (`src/render/papergrain.ts`), the same grain as the fighters but a little softer, and `Cards` in `stage.ts` puts a soft shadow under each card and turns its grain its own way. New scenery gets both by using `Cards` and `notebook.ts`'s `lambert`. The cream rim stays off the scenery: it is what lifts the fighters off the page.

Code IDs will be short English (`kami`, `sumi`, `graph_dojo`), so display names can change freely.

**Tone rules**
- Samurai film, school-desk materials: stern, quiet characters; the charm lives in the materials.
- Straight lines and flat facets only: no smooth curves, even on the sun and moon.
- Red is paper, not blood: cuts read as dramatic, never gory.
- Reference, not copy: no characters, faces, logos, signature moves or systems from the references; no real brand names (the marble covers have no label).
- Japan as seasoning: names, torii, katana, hakama. Any visible Japanese text gets checked by a native speaker before release.

## Palette (unchanged)
| Name | Hex | Role |
|---|---|---|
| Paper white | `#FBFAF6` | Fighter cards; the main color |
| Fold grey | `#DCD8CF` | Far limbs, shaded facets |
| Sumi ink | `#18171C` | Edges, hair, gates |
| Cut red | `#D7262E` | The inside of the paper. Only where cut |
| Core shadow | `#8F1219` | Deep inside the cut |
| Blade steel | `#E9EEF2` | Blades |
| Graph blue | `#9CC0DC` | Grid and ruled lines |
| Legal yellow | `#F6E27F` | Sun, glints, tells, parries |
| Marble black | `#141316` | Covers, night |
| Kraft card | `#B98B5E` | The desk |
| Indigo | `#2E3F8F` | Kami's accent |
| Gold | `#D9A21B` | Sumi's accent |

Menu tokens (all text passes WCAG AA; lowest pair 5.6:1):

| Token | Day (desk paper) | Night (marble cover) |
|---|---|---|
| Background | `#F5F4EF` | `#121115` |
| Card | `#FFFFFF` | `#1C1B20` |
| Text | `#18171C` (16.2:1) | `#F3F1EA` (16.6:1) |
| Muted text | `#57555E` (6.7:1) | `#A8A5AE` (7.8:1) |
| Red text / links | `#B0141C` (6.4:1) | `#FF6F6F` (6.9:1) |
| Blue labels | `#2A5F8F` (6.1:1) | `#8DBAE3` (9.2:1) |

## Type and icons
- **Display:** Big Shoulders Stencil Display (stencil letters are cut from paper).
- **Body:** Atkinson Hyperlegible.
- **Margin notes:** Caveat, sparingly.

Icons in `art/icons/` (katana, high, low, jump, clean cut, dodge): flat paper shapes, straight edges, white sticker border with an ink hairline, two tones at most, side view, red only on a cut, on a light graph-paper tile.

## Technology
| Option | Verdict |
|---|---|
| **Flat card pieces, cut in 2D (in the game since 2026-11-02)** | Each piece's outline is read from the Blender model; borders, slash marks and the K.O. split are 2D shapes worked out in the piece's own plane, then given thickness. Exact, cheap, and the halves get exact physics shapes. |
| Faceted shells + inverted-hull outline + clipping-plane cuts | The first build's folded 3D fighters (and the mock-up). Replaced by the cut-outs. |
| Decals or painted textures for hit marks | Stretch or float; a slash cut into the card follows the paper exactly. |
| Rapier physics for halves | **Chosen by Marz, in the game since 2026-11-02.** Cosmetic only: halves bounce off pop-ups and pile up, never part of the rules. Loads in the background; until it has, halves use a scripted fall. |

**Fighting-game foundations:** a fixed 60-steps-per-second clock decided only by inputs, in tested code separate from drawing; every move as data (wind-up, active and recovery frames, reach, damage, chip, stun); hit areas per move; a short input buffer (the mock-up keeps a press for 0.1 s); online by sending only inputs (input delay since the first build; rollback and WebRTC in Milestone 2).

**Budgets:** about 2 MB to the first fight, Rapier (about 2 MB, 760 KB compressed) loading in the background; a fighter is 11 pieces drawn in 22 draw calls, a half in 2; scene under 30,000 triangles and 500 draw calls with halves on the page; 60 fps on integrated laptop graphics with one 2048 shadow map. The puppet file is 16 KB.

## Logo and store art (since 2026-11-02, #41)
- **Menu layout:** the fighters are always part of the picture. From 1100 px wide the menu is on the left, the title's leaderboard on the right, and the camera frames the fighters in the space left over (`strip` in `src/render/view.ts`). Narrower windows stack the cards. The big logo is for the title and welcome screens only. `tests/title-fit.test.ts` checks 1280x720, 1280x800, 1920x1080 and a 390x844 phone
- **Logo:** "PAPERCUT" in the display stencil, on a cream sticker with an ink edge, cut in two along an 8-degree slant. The top half has slipped along the cut and the red inside of the paper shows in the gap (the red rule holds). Made in code (`tools/store/logo.js`), used for the menu title (`public/logo.png`), the Steam capsules and the transparent library logo.
- **Key art:** Kami's light slash counter-cutting Sumi mid-heavy on the Legal Pad Grove, 0.9 s after the cut, as Sumi comes apart. Rendered from the game itself with the HUD hidden; no paint-over, so it always matches the game.
- **Store assets:** every Steam capsule, library image, screenshot and both trailers are in `art/store/`, rendered by `tools/store` (`npm run store:art`, `store:shots`, `store:trailer`, `store:highlights`). The highlights trailer replays scripted inputs for both fighters from `art/store/trailer/highlights.json`, wearing the customization looks. Re-run after any model or look change (#37). Uploading them: [steam-store.md](steam-store.md).

## Making the art
- **Now:** the puppet is drawn in Blender as flat pieces: `art/fighters/puppet.blend`, exported to `public/models/puppet.glb`. Straight edges only, one flat colour per shape (a Blender material named `pc_<role>`), printed details laid just in front of the paper, each piece's origin on its pin. Kami is painted in Blender; Sumi recolours a few roles (hakama, pleats, sash, grip) in code. Click-by-click guide: [blender-pipeline.md](blender-pipeline.md).
- **Next:** key poses as Blender poses (they're in code today), then new blades on the same piece list, so each one is a drawing job, not a coding job.

Concept prompt:
> Original paper cut-out samurai puppet, flat pieces of coloured card joined at the joints like a split-pin puppet, body facing the viewer with the head in profile, wide kimono sleeves, flared pleated hakama, black paper hair with a topknot, stern face with a heavy brow, indigo sash, katana with an indigo-wrapped grip, one bold black outline with a thin white rim around the whole figure, the sword outlined separately, kendo stance with arms extended, standing on blue graph paper in an open notebook, flat colors, straight edges only, no text, no red anywhere.

Check the commercial-use terms of any image tool, and don't name other franchises' characters in prompts.

## Decided 2026-11-01 (updated 2026-11-02)
- A 3D weapon fighting game: paper health strip plus red body cuts, best of 5 rounds of 60 seconds with page turns between, the cursor guard stance (above or below the waist), light and heavy slashes, fast feet and deadly commits, the counter cut as the touch of death.
- Kami (player 1) and Sumi (player 2 / dummy); Rapier physics for the cut halves (cosmetic).
- 2026-11-02: fighters are papercraft samurai modelled in Blender to Marz's model guide, moving in stop-motion pose snaps; Endless keeps the last 5 bots' halves on the page.
- Mouse controls: cursor guard, left click light, right click heavy, keyboard movement; feint and riposte; no two players on one PC, no gamepads for now.
- A practice dummy in Milestone 1 and a computer fighter later; one shared move set in Milestone 1.
- Since the first build (2026-11-02): Endless mode, custom room rules and tournaments show player names on the HUD; their rules are in the GDD.
- 2026-11-02 (#38): players pick their own look (colours, outfit print, sword style), shown to the rival and tournament watchers; Endless bots wear random looks.
