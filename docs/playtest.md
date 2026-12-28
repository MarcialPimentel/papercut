# Papercut — Playtest guide

_For the first online build (2026-11-01)._

## Open the game

- **Live:** https://papercut.marz.gg. The build number is in the bottom-right corner.
- **Desktop app (Windows, Steam Deck):** download it from a pull request's CI run; click-by-click in [desktop.md](desktop.md).
- **On your PC:** `npm install`, then `npm run dev`, then open http://localhost:5173.

Use a desktop browser with a mouse, or plug in a controller (Xbox-style, PlayStation or Steam Deck). Phones get on-screen buttons, but the game is made for the mouse or a controller.

## Controls

| Action | Input |
|---|---|
| Guard high / low | Flick the mouse up / down (Flick style, default), or the crosshair above / below your fighter's waist (Cursor style). Switch in Settings on the main menu |
| Light slash | Left click |
| Heavy slash | Right click |
| Feint (during a heavy's wind-up) | Left click or Q |
| Walk | A / D |
| Dash / backdash | Double-tap D / A |
| Jump | Space or W |
| Rematch (when the match ends) | R or the Rematch button |
| Hitbox view on / off | H |
| Fullscreen on / off (desktop app) | F11 or Alt+Enter |
| Tuning panel (Practice only) | T (the fight pauses while it's open) |
| Free the mouse / back to the menu | Esc frees the mouse (held during a fight), Esc again or Leave for the menu |

**Controller:** left stick (or d-pad) left / right walks, up / down guards high / low (the guard stays where you last pushed it). RB or X light, RT or Y heavy, B feint, A jump, LB dash (backdash with the stick at rest), View restarts, Menu for the menu. In menus: stick or d-pad moves, A picks, B goes back.

**Change any key or button** on the **Controls** screen (main menu): pick a box, press the new key, click or button. It is saved with your other settings (this browser, or the desktop app).

## Ways to play

The title screen lists the modes in this order: Ranked, Fight a friend, Story, Endless, Dojo Defense, then Training and Tutorial side by side. Your fighter, How to play, Leaderboard, Replays, Settings and Controls are the small buttons underneath.

1. **Ranked:** rated fights with standard rules. You're paired with someone close to your rating; the search widens the longer you wait. Your first 5 matches are placement, then you get a division: Tissue, Newsprint, Cardstock, Washi, Gold Leaf. Your division and points show under the Ranked button, and a badge sits next to each name in the fight. At the end you see your points change. There's no rematch, and leaving before the end counts as a loss (unless the server restarts for an update: then the match is called off and nobody's points change). The server decides the result by re-playing the fight itself. Your ranked identity lives in this browser: a private window, another browser or another PC is a new player. In the desktop app with Steam open, Steam Cloud carries it, so your rating follows your Steam account.
2. **Fight a friend:** opens a screen with two choices, plus a box for a room code your friend sent you.
   - **Duel:** first pick the room's rules (rounds, health, timer), then you get a link and a 4-letter room code. Send the link; the fight starts as soon as they open it. You are Kami (left), they are Sumi (right), each in the look you picked on the "Your fighter" screen. Your name has a yellow "you" tag.
   - **Tournament:** 3 to 8 friends. Pick the rules, type your name, send the link; the host presses *Start tournament*. One fight at a time, everyone else watches it live; the bracket shows between fights.
   - **Fight whoever is waiting** (small button at the bottom, unranked): pairs you with the next person who presses it (standard rules: best of 5, 80 health, 60 seconds).
3. **Endless:** one bot after another, one round each, on one page (no page turns): each new bot steps in on your left or right. Your strip carries over and refills by half every 5 bots, and the bots get smarter every 5. From bot 11 you face the computer fighter, which moves and baits like a person. One lost round ends the run; your best run shows on the title screen. Every finished run goes to the **Leaderboard** (button under the menu): the server re-plays it first, and the end of the run tells you your place.
4. **Dojo Defense:** a push across the notebook. Press *Dojo Defense* on the title screen, then *Play solo* (against a bot) or *Room with a friend* (you get an invite link). One heavy empties the strip. Cut your rival down and you have the way: run for their cover (Kami runs right, Sumi left) while they unfold again in your path. You can't get past a living rival, not even by jumping, so cut them down. Walk off the page's edge to turn the page; cross the far edge of their cover to win. The box at the top shows the five spreads and who has the way. What to tell me: does it stay a duel, or turn into a race? Is 1.5 s before they come back, and 6 m ahead, right? Does a fighter who comes back too close to the edge (and so only appears on the next page) feel like a free page? Is the bot fun to push against?
5. **Training** (was "Practice vs Sumi"): pick who you face: **Dummy** (stands still), **Easy**, **Medium** or **Hard** (the computer fighter). With Dummy, Easy and Medium, a yellow glint on the blade means Sumi is about to switch guard; Hard gives no glint. Easy and Medium wait for you to walk in, as Endless's first bots do; Hard comes at you. R restarts. T opens the tuning panel (below).
6. **Tutorial:** a guided fight against Sumi, step by step (about 3 minutes). It's offered the first time you open the game, and it's always on the title screen. Tab skips a step.

7. **Story** (a trial, three fights): pick Kami or Sumi, then a page. **Nori** sticks to one guard, **Hasami** swings slow heavies, and **The last page** is Nori, Hasami and your old partner in a row on one strip that never heals. A win is saved at once and unlocks that rival's hat and print in **Your fighter**. R starts the fight again; Esc goes back to the pages. What to tell me: could you tell the rivals apart by how they fight? How many tries did the last page take, and did you want another?

## Your fighter

On the main menu, **Your fighter** opens your name and the look picker. **Name** is what rivals see over your health strip online, in tournaments, Ranked and the Endless leaderboard (up to 14 letters, numbers, spaces and _ . ' -). It shows in a tag under the preview while you type and is saved when you press Enter or leave the box. Leave it empty and you get a "Ronin" name with four letters and numbers. At the top, next to the title, pick **Kami** (topknot, wide sleeves) or **Sumi** (long hair, tied-back sleeves). Then the look picker: 9 colour sets, dark or light robe, 6 outfit prints (3 more, and 3 hats, from the story) and 4 sword styles, with a 3D preview that turns its guard high and low. **Page** only changes the preview's background, to check the look on each spread. Your pick is saved in this browser and sent to your rival when an online fight starts. One fighter always wears a dark robe and the other a light one: if you both pick the same side, player 2's robe flips. Looks never change the fight (every sword has the same reach). Endless bots wear random looks.

**Rank belt:** under the coat your fighter wears the paper of your Ranked division: string until your 5 placement matches are done, then Tissue, Newsprint, Cardstock, Washi or Gold Leaf. Its name is in a tag under the preview. You can't pick it; it comes from the server and changes with your division. Rivals and tournament watchers see it in every online mode. Bots wear none.

**Title-screen leaderboard:** the panel out on the right side of the title screen (below the menu on a narrow window; the title screen fits without scrolling down to 1280x720) switches between Ranked (top 10 by rating, division and points) and Endless (top 10 best runs). Your own place shows underneath, and the game remembers which one you picked.

## Replays

On the title screen, **Replays** lists your last 20 online fights (quick match, friend rooms, tournaments and Ranked), newest first: won or lost, your rival's name, the mode and when. Pick one to watch it again, seen from your side. Controls (buttons at the bottom, or keys): **Space** pause / play, **→** one frame on (pauses), **←** back 5 seconds, **↑ / ↓** faster / slower (0.25x, 0.5x, 1x, 2x), **From the start**, and **Esc** or **Your replays** to go back to the list. H still shows the hitboxes. Replays are kept 90 days. After an update that changes the fight rules, older replays show greyed out ("older rules"), since they would play out differently. Fights from before replays existed aren't listed. Like Ranked, the list follows your identity in this browser (or Steam Cloud in the desktop app).

## What to try

- **New looks (2026-12-23):** open Your fighter and try the prints Cranes, Checker and Sheet music, and the colours Matcha and Wisteria, dark and light. Fight a friend with each of you in a new look: can you always tell who's who, and read a high or low guard at a glance?
- **Rank belts (2026-12-23):** open Your fighter while online: the belt under your coat should match the division on the Ranked button. Fight a friend (or a second browser): do you both see both belts? Can you tell your rival's rank mid-fight without it pulling your eye off their sword?
- **Tutorial (2026-11-02):** play it from start to finish without reading How to play. Does every step make sense from its one line? Where did you get stuck, and did the hint (after 3 tries) help? At the end, could you say what a counter cut is? Then switch Guard to Cursor in Settings and replay the first step: the prompt should talk about the crosshair instead of flicks. With a controller: start the tutorial with A, check every prompt names pad buttons (left stick, RB, RT, B, A), and that LT skips a step.
- **Guard:** block a light, then a heavy (a heavy chips a sliver of strip through a block).
- **Parry into riposte:** keep the wrong guard, flick the mouse to the right height just before their slash lands ("Parry"), then click at once: your slash is a riposte (fast, heavy damage, can't be parried).
- **Feint bait:** start a heavy (right click) and cancel it with a left click. Does your rival swing into it?
- **Counter cut:** hit someone while their heavy winds up, or right after they miss: instant K.O. The round banner says which it was.
- **Jump a low slash.** Then try a jump-in slash against someone guarding high: after it's blocked you're stuck for a moment on landing, and they can cut you.
- **A full match:** best of 5 (first to 3), the page turns between rounds, the winner stands on the back cover.
- **Custom room:** try best of 1 with 50 health (deadly), or endless rounds with no timer. The status line in the corner shows the room's rules.
- **Tournament:** with 3+ people (or several browser windows), run a bracket to the end. Does watching feel smooth? Does everyone land back on the bracket after each fight, and does everyone see the same champion?
- **Kami or Sumi:** open Your fighter and click **Sumi** at the top: the preview grows long hair and tied-back sleeves, and the fighter on the menu behind changes too. Pick Kraft or Plum: Sumi keeps the hair in any colours. Play a match against a friend (or a second browser) as Sumi: they should see Sumi, and you both still wear one dark and one light robe. On a controller, the Kami / Sumi row is the first row: left / right switches.
- **Your name (name build):** open Your fighter: there's already a Ronin name. Type your own and press Enter; the tag under the preview changes. Play a quick match or invite room against a friend (or a second browser): both of you should see both names over the health strips, not Kami / Sumi. Open a tournament: the lobby's name box shows the same name. Does 14 letters feel like enough?
- **The cut-out fighters (2026-11-02):** watch a heavy's wind-up: can you read high from low as quickly as before? Turn around (jump over the dummy): the cards flip. Land a few hits: red slashes cut through the paper. K.O. the dummy: the halves should fly, bounce off the pop-ups and lie flat on the page.
- **Heavy rework (2026-11-02):**
  - Throw a heavy at a guarding Sumi: it should step in, say "Stagger", and knock Sumi's blade up. Click a light right after at the other height: it should land before Sumi can do anything. Does a heavy now feel worth throwing?
  - Have a friend (or Endless bots) try to counter-cut your heavy: it should take a read, not just fast fingers. Too safe now, or still too risky?
  - Miss a heavy on purpose: the rival can still punish it, but only a quick punish is an instant K.O.; a late one is a normal cut.
- **Text size (2026-12-23):** Settings → Text size → Larger. Everything on that screen grows at once. Look at the title screen, a Training fight, the tutorial and Feedback: is anything cut off or in the way? In a fight the strip moves under the name, at full width, and the tutorial prompt moves below the fighters. Close and reopen the game: it's still Larger. Set it back to Normal: the game should look exactly as before.
- **Colour help (2026-12-23):** Settings → Colour help → On, then Training. Land a light, then swing at the air: the cut's line is broad with white down the middle, the miss is one thin line. Cuts on the robe have a white torn edge. Press H and start a heavy: your box is crossed out while you're open. If you know someone who is colour-blind, ask them to play with it off and on.
- **Hitboxes (2026-11-02):** press **H** in a fight to show them. Green boxes are bodies (red while open to a counter cut, gold while stunned or staggered); the blue line is a slash's reach, faint while it winds up. Does every hit you see land, and every miss look like a miss? Note anything that looks off (which move, high or low, how far apart). Air slashes cut down at the rival (since 2026-11-04): the blue line slopes from the hilt to the tip, and it lands from anywhere in the jump if the rival is in reach.
- **Spacing:** fighters start further apart and walk and dash further, so the spacing should feel as before with honest swords. Too roomy or too cramped?
- **Endless:** how far do you get? The cut bots' halves pile up on the page (the last 5 stay). From level 2 (bot 6) the bots block heavies they see coming, punish your misses and swat jumpers. From bot 11 the computer fighter takes over. Does that feel like a fair step up, or a wall?
- **Training:** are Easy, Medium and Hard clearly different? Does Hard feel like fighting a person?

## Match stats

https://papercut.marz.gg/stats shows the numbers from every finished online match, Endless run and tutorial (on your PC: http://localhost:5173/stats, kept until the server restarts). Pick a build, the rules and a guard style at the top. Useful questions for tuning:

- **How rounds end:** if counter cuts end most rounds, heavies are too risky; if time ends many, fights are too passive.
- **What each slash does:** how often heavies land, get blocked, parried or feinted, and how often a blocked heavy's stagger is followed by a cut.
- **Kami vs Sumi:** should stay near 50%. If not, one side has an edge.
- **Flick vs Cursor vs controller:** how often each guard style wins against players using a different one.
- **Tutorial: where players get stuck:** for each of the 9 steps, how many players reached it, did it, skipped it or left the game there, their failed tries and how long it took. A step with many skips, leaves or failed tries needs a clearer line or hint, or an easier set-up. Look here before changing the tutorial.

## Feedback and play stats

- **Feedback button:** on every screen (bottom left in the menus, next to Sound and Leave in a fight; in a fight press Esc first to free the mouse). Pick Bug, Idea, Confusing or Other, write a line and press Send. Esc or Close shuts it. Ask testers to use it instead of messages: the note arrives with the screen, mode, build and device attached.
- **Players page:** https://papercut.marz.gg/players (private, with your key; [players.md](players.md)). The feedback inbox, then who plays, who comes back, a new player's path, modes, frame rates on each platform, online lag and errors.
- **Play stats** can be turned off in Settings → Play stats. What's sent is listed in [players.md](players.md) and [privacy.md](privacy.md).

## What to report

## Tuning the fight (T in Practice)

1. In Practice, press **T**. A yellow legal-pad sheet opens on the right, the fight pauses and the mouse is freed.
2. Drag any slider. The new number shows in red, with the game's own number in a small box next to it: click that box to put one number back. **Reset all** puts every number back.
3. Press **T** (or Esc, or Close) to fight with the new numbers. **R** restarts the match, even with the panel open.
4. Your numbers stay in this browser for Practice, so they're still there next time. The bottom-left line says "(tuned numbers)" while any are changed.
5. When you like a set, click **Copy numbers** and paste it to Claude: it lists each changed number as "game value -> your value", and Claude makes them the game's numbers in a PR.

Online fights, tournament fights and Endless always use the game's own numbers, whatever the panel says. Frames are 1/60 of a second.

- **Feel:** do the slashes, blocks and parries feel crisp? Is anything too fast or too slow to react to?
- **Reading:** can you tell the rival's guard height and when a heavy is coming?
- **Flick vs Cursor guard:** play a few rounds with each (Settings → Guard on the main menu). Is Flick snappy? Does the guard ever switch when you didn't mean it (while clicking or walking), or not switch when you flicked? If it's close, try the Flick sliders in the tuning panel (T in Practice) and tell me the numbers. Keep Flick, or go back to Cursor?
- **Online:** the bottom-left line shows the room, the input delay in frames (2 is great, 6 is the most) and how many frames are being guessed right now (rollback: 0-3 is normal on a good connection, 8 is the most before the game waits). Did it feel laggy? Did you ever see "Waiting for your rival's connection" or "Out of sync"? If "Out of sync" shows up, note the frame number and tell Claude.

## Steam (desktop app)

With Steam open, the desktop app connects to it: achievements, Steam Cloud, the Shift+Tab overlay and what friends see you doing. Until Papercut's own Steam app exists it runs as Valve's test app (Steam shows "Spacewar") and only four achievements pop up (Spacewar's). Click-by-click test steps and the setup for the real app: [steam.md](steam.md). Without Steam the app runs the same as before.

## Known limits of this build

- Online fights wait for the slower player: if either player's tab is hidden or their connection hiccups, the fight pauses for both.
- The fight numbers are still being tuned: use the tuning panel (T in Practice) and send Claude the numbers you like.
- The K.O. halves use paper physics once it has loaded (a couple of seconds after the page opens); a K.O. before that uses a simpler scripted fall.
