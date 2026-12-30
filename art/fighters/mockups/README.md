# Fighter mock-ups, 2026-12-30

**Marz picked D2 ("i think D2 looks the coolest"). It shipped as model v7: `../build_v7.py`, `../shoot.mjs`.** `mock.js` was written against v6's drawing code (commit `bfb1f61`) and no longer runs on newer code.

Options to replace the v6 fighters. Nothing here ships: `mock.js` only changes the fighters in the test browser.

- `compare.jpg`: v6 and A to D in the fight view. `close-*.jpg`: arms, hands and sword. `lines.jpg`: thin or bold line. `checks.jpg`: K.O. angle, cut in half, other outfits.
- A: each arm is one sleeve sheet with no elbow. B: Marz's drawing (`../reference/marz-front-2026-12-30.webp`), hanging sleeves that swing and a straight forearm. C: a cape covers both arms. D: side-on body, short sleeves, straight forearms.

## Round 2: D1 to D3
Marz, 2026-12-30: "Maybe if we make the sleeves shorter and have hand and wrist that might sovle the issue?", "Bottommost probably does look the best, but im worried my players might react to missing the longer/flowy siloutte."

D's stance with short sleeves, a bare wrist, and the near hand moved to the back of the handle so its wrist shows. The width comes back on the body, where nothing can fold: D1 long open coat, D2 the drawing's wave sleeves hanging open from the shoulders, D3 the first model's boxy coat and square sleeves. Pictures: `round2.jpg`, `close-D1.jpg` to `close-D3.jpg`, `checks-round2.jpg`.

Known: half-way through a turn, a gap opens between the wrist and the fist, because the sheets stand apart. The real build must close it.

## Why v6's arms look folded
In high guard the front hand is 0.20 m from the shoulder, but the arm is 0.68 m long, so the elbow shuts to 32 degrees (`v6-bends.txt`). Both halves are the same colour. A new sleeve shape cannot hide that; the arm must have no such elbow.

## Stacking
- It works. Each sheet sits 21 mm in front of the last, with its own thin edge and a soft contact shadow kept inside the figure with the stencil buffer.
- From the fight camera the spacing alone is about half a pixel. The shadow and edge make the look.
- The outer line is drawn once around the whole figure, so more sheets never thicken it.
- Draw order: sheets, ink line, cream rim, shadows.

## Speed (one short run on the dev PC, 1280x800, median time to draw the scene; the numbers are noisy)
| | v6 | A | B | C | D |
|---|---|---|---|---|---|
| Draw, ms | 2.5 | 2.9 | 3.0 to 4.0 | 3.1 | 3.8 |
| Meshes, both fighters | 44 | 86 | 106 | 66 | 106 |
| Re-cutting one fighter for a new pose, ms | not measured | 7.4 | 8.3 | 7.7 | 6.1 |

shortcut: the mock-up re-cuts the whole fighter for each new pose, which is too slow for a real fight at 60 frames a second. The real build must keep rigid sheets and only redraw what changes shape.

## Rebuild
```
blender -b art/fighters/versions/samurai-v6.blend --python art/fighters/mockups/build.py
node art/fighters/mockups/shoot.mjs <shots> v6,A,B,C,D guard,windup,strike,block fight
node art/fighters/mockups/shoot.mjs <shots> A,B,C,D,B2 guard,strike hands
node art/fighters/mockups/shoot.mjs <checks> A,B,C,D x checks
python art/fighters/mockups/sheet.py <shots> <checks>
# round 2: the same with v6,D,D1,D2,D3 (add strikelow), then sheet.py <shots> <checks> 2
```
