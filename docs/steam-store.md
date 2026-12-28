# Putting Papercut on Steam: the store page

_Written 2026-11-02 for issue #41, updated 2026-12-28. Steam's rules change now and then; where this guide and Steamworks disagree, Steamworks wins (and tell Claude, so this guide gets fixed)._

Everything to upload is in [`art/store/`](../art/store/); the words are in [`art/store/store-copy.md`](../art/store/store-copy.md). This guide covers the account, the fee, the store page and "Coming soon". The desktop app is in [desktop.md](desktop.md); achievements, cloud and the rest of the Steam features are in [steam.md](steam.md).

## Where it stands (2026-12-28)

The app exists on Steam and is **hidden**. Nothing is public and nothing has been sent for review.

| Item | State |
|---|---|
| Steamworks account, $100 fee, app created | Done |
| Basic info, descriptions, tags, support link, developer and publisher name (MARZ) | Saved |
| Content survey | Published on Marz's yes, 2026-12-27 |
| App icon and shortcut icon (the cut "P") | Uploaded; approved by Marz 2026-12-28 |
| Five screenshots | Uploaded as a draft; waiting for Marz's look |
| Capsules | Not uploaded: the logo needs to be bigger on the header and main capsules first |
| Library art | Not uploaded |
| Controller answers | Waiting for a test with a real controller |
| Planned release date, price | Marz's calls, not set |
| Trailers | Need a new cut: the 34-second play trailer shows an old fighter model (v3) |

## The clock

| Step | How long |
|---|---|
| Store page review | Allow a week. If Valve asks for changes, it's reviewed again |
| "Coming soon" page public | At least 2 weeks before release |
| Build review | Allow 3 weeks |
| Wait after paying the fee | Valve's public pages have said both 30 and 21 days. The fee was paid by 2026-12-27, so this is over by late January 2027 either way |

The fee is $100 per game, non-refundable. Valve gives it back in the payouts once the game has earned $1,000.

## Parts 1 and 2: join Steamworks and create the app

Done (2026-12). For another game: pay the fee at **https://partner.steamgames.com**, then click **Create new app**. Only Marz enters payment, tax, bank or ID details.

## Part 3: Fill in the store page

From the app's landing page, click **Edit Store Page**. Work through each tab; the items marked with a star (*) are required. Click **Save** at the bottom of each tab. A bar at the top means there are unpublished changes; that's fine until Part 4.

### Basic Info tab
1. **Short description:** paste the short description from `art/store/store-copy.md`.
2. **Genre:** Action and Indie. Leave the others unticked.
3. **Developer / Publisher:** **MARZ**, for both (Marz, 2026-12-27).
4. **Supported languages:** English (interface and subtitles). No full audio. Only tick languages the game actually supports.
5. **Website:** `https://papercut.marz.gg`. (Steam doesn't allow links inside the descriptions, so this is the place.)
6. **Controller support:** the game has it since #32 (menus and fights). Test it with a real controller before answering Steam's questions. **Steam Deck:** leave it untested until someone has played it on a Deck.
7. **Release date:** Marz's call. Don't enter one without Marz's own yes.

### Description tab
1. **About This Game:** paste the long description from `art/store/store-copy.md`, tags and all (`[h2]`, `[b]`, `[list]` are Steam's formatting).
2. **Content Survey:** done and published on 2026-12-27, including the AI disclosure. Answer it again if the game's content changes.
3. **Only list what's in the game.** If a mode is added or dropped, change `store-copy.md` and this text together.
4. **Legal / EULA:** skip (Steam's default subscriber agreement applies).
5. **System requirements:** not filled in yet. Measure the desktop app on a modest PC first.

### Tags (Tag Wizard)
1. On the landing page, find **Tags** (or the **Tag Wizard** link in the checklist).
2. Add the 16 tags from `art/store/store-copy.md` **in that order**. Drag to reorder if needed: the first 5 describe the game everywhere on Steam.
3. If a tag isn't offered, pick the closest one the wizard suggests.

### Graphical Assets: store
Go to **Graphical Assets → Store Assets**. Drag the files onto the drop area; Steam sorts them by size. The header capsule and library header are the same size, so pick the type for those two by hand.

**Before uploading:** make the logo bigger on the header and main capsules (it covers about an eighth of the picture or less). Valve's rules also ask for PG-13 capsule art, and ours shows a paper fighter cut in two, so check that with the new render.

| Box | File in `art/store/` |
|---|---|
| Header Capsule (920 x 430) | `capsules/header_capsule_920x430.png` |
| Small Capsule (462 x 174) | `capsules/small_capsule_462x174.png` |
| Main Capsule (1232 x 706) | `capsules/main_capsule_1232x706.png` |
| Vertical Capsule (748 x 896) | `capsules/vertical_capsule_748x896.png` |
| Page Background (1438 x 810, optional) | `page_background_1438x810.png` |

### Graphical Assets: library
Same page, **Library Assets** section (or tab).

| Box | File |
|---|---|
| Library Capsule (600 x 900) | `library/library_capsule_600x900.png` |
| Library Header (920 x 430) | `library/library_header_920x430.png` |
| Library Hero (3840 x 1240) | `library/library_hero_3840x1240.jpg` |
| Library Logo (1280 wide, transparent) | `library/library_logo_1280x387.png` |

After uploading the logo, Steamworks shows a **preview** of the hero with the logo on it: pick **bottom left** for the logo position.

### Icons
Under **App Admin → Client Images**. Both are the cut "P", not the sword: it still reads at 16 pixels.

| Box | File |
|---|---|
| App Icon (184 x 184 JPG) | made from `logo/community_icon_512x512.png` |
| Shortcut Icon (512 x 512 PNG) | `logo/community_icon_512x512.png` |

Leave "Convert shortcut icon to app icon" unticked: the App Icon has its own file.

### Screenshots
Five are on the page, taken on 2026-12-28 from build `cd486c6` with model v5. In order: leap attack, stagger, round start, Endless, match won. All five are marked **Gameplay** and **suitable for all ages**, because none shows a cut fighter. Steam needs five of each.

The eight in `art/store/screenshots/` show the old model (v3). Don't upload those.

### Trailers
**Hold these:** the gameplay trailer below shows the old model (v3) and needs a new cut first.

There are two. Upload both; the highlights cut goes first, because Steam autoplays the first trailer (muted) on the store page.

1. On the landing page, open **Trailers** (or **Graphical Assets → Trailers**). Click **Upload new trailer**.
2. Pick `art/store/trailer/papercut_highlights_1080p60.mp4`. Name it "Papercut highlights". **Category: Gameplay.**
3. Upload again: `art/store/trailer/papercut_trailer_1080p30.mp4`, named "Papercut gameplay trailer", **Category: Gameplay.**
4. Wait for **"Converting"** to finish on both (minutes to an hour). Drag **Papercut highlights** to the **first** position and tick both as shown on the store page.
5. Leave the posters as Steam's automatic ones (no text allowed on them).

## Part 4: Check, submit for review, then go public

1. Click **Preview changes in store** (top right) and look over the page: capsule, screenshots, trailer, text. Check it in the small preview too: the logo must stay readable.
2. Open the **Publish** tab and click **Prepare for Publishing**, then **Publish**. This only uploads the page to Steam's servers; it stays hidden until it's approved and you make it visible.
3. Back on the landing page, the **Store Presence** part of the checklist should be all green. Click **Mark as ready for review** (at least 7 working days before you want the page public).
4. Wait for the email from Valve (usually 3 to 5 working days). If they ask for changes, tell Claude what they said; most fixes are one re-render.
5. Once approved, a **"Release your Coming Soon page"** (or similar) button appears on the landing page. Click it. The page is now public, people can wishlist it, and **the 2-week clock starts**.

## Refreshing the art later

Everything in `art/store/` is rendered from the real game by code, so when the fighters change (#37) or the fight is tuned, Claude re-runs:

```bash
npm run store:art
```

```bash
npm run store:shots
```

```bash
npm run store:trailer
```

```bash
npm run store:highlights
```

The highlights trailer plays scripted inputs for both fighters, kept in `art/store/trailer/highlights.json` (the Endless clip's inputs are in `endless.inputs.json`). If the fight is tuned and a clip no longer does what it should (a parry turns into a block, say), the render stops and names the clip; Claude re-times its script with `npx tsx tools/store/tas.ts <clip> -v`.

Then upload the new files over the old ones in Steamworks (same boxes) and publish again. After release, store page changes go live as soon as you publish.

The tools need a headless Chromium. If `npm run store:art` says it can't find one, run `npx playwright-core install chromium` once.
