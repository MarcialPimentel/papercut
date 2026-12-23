# Papercut — privacy

Not legal advice: this is what the game does, written so it can go on the store page and the website. Have it checked before the Steam launch.

## For the store page / website

> **Play stats.** Papercut sends anonymous play stats to help improve the game: which modes are played and for how long, how matches end, frame rate, and error messages. They're linked to a random code made on your device, never to your name, Steam account or IP address, and are deleted after 90 days. You can turn them off any time in Settings → Play stats.
>
> **Feedback.** If you send a note with the Feedback button, it's saved with the screen you were on, the game version, your device type and browser, so we can follow up on what happened.
>
> **Online play.** Online fights keep your chosen name, look, and the inputs of each fight (for replays and checking results; inputs are deleted after 90 days). Ranked keeps a rating linked to a random code your game stores, and people you fight or who watch your fight can see your rank as a belt on your fighter.

## What's kept, and for how long

| What | Where | Kept |
|---|---|---|
| Play stats (`play_events`) | Papercut's database on the hub | 90 days, then only each day's totals (`play_days`: player counts, minutes, mode counts) |
| Feedback notes (`feedback`) | Same | Until deleted by hand |
| Online fights (`matches`) | Same | Summary kept; inputs deleted after 90 days |
| Tutorial reports (`tutorial_runs`) | Same | Kept (anonymous) |

The install code (`papercut.install`) stays on the player's device and is not synced to Steam Cloud. "Play stats" on or off (`papercut.stats`) follows the player through Steam Cloud. With play stats off the game sends no play stats and no tutorial reports; ranked fights, the Endless leaderboard and feedback notes still work, because they're the game itself or something the player chose to send.
