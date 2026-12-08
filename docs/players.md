# Papercut — the Players page (play stats and feedback)

https://papercut.marz.gg/players is private: it opens with a key that only you have. It shows who plays and how, and the **feedback inbox**: every note players send with the Feedback button. Check it before planning a build.

The public https://papercut.marz.gg/stats stays about balance (slashes, parries, guard styles, the tutorial's hard steps). Player numbers live here, never on a public page.

## Turn on the Players page (one time, after the play stats build is merged)

Until this is done the game still collects play stats and feedback, but https://papercut.marz.gg/players says "not set up".

The script [`deploy/hub/add-players-key.sh`](../deploy/hub/add-players-key.sh) does everything on the server. It makes a random key, keeps it in `/opt/hub/.env`, adds `PLAYERS_KEY` to the papercut service in `/opt/hub/docker-compose.yml`, checks the file (and puts it back if the check fails), and restarts only Papercut. Safe to run twice.

1. Open **PowerShell** on your PC.
2. Go to the Papercut folder and get the latest `main`:
   ```
   cd $HOME\Documents\GameDev\papercut
   git checkout main
   git pull
   ```
3. Run the script on the hub. Replace `<hub address>` with the hub's IP (the same address as the `DROPLET_HOST` secret):
   ```
   Get-Content -Raw deploy/hub/add-players-key.sh | ssh -i "$HOME\.ssh\hormigas-deploy" deploy@<hub address> "cd /opt/hub && tr -d '\r' | bash -s"
   ```
4. The last lines say **"Done. The Players page is on"** and print your key. Save the key in your password manager, then close the PowerShell window.
5. Open https://papercut.marz.gg/players, paste the key, and press **Open**. The browser remembers it for 30 days.
6. Tell Claude it's done, so the hub repo (MarcialPimentel/hub) gets the same `PLAYERS_KEY` line in its copy of `docker-compose.yml`.

Lost the key? On the hub, `grep PAPERCUT_PLAYERS_KEY /opt/hub/.env` shows it. To change it, delete that line from `.env` and run the script again.

## What's on the page

All numbers cover the last 30 days. A "player" is one install of the game (a random code made on their device): someone on a PC and a Steam Deck counts twice.

- **Feedback:** newest first, with the kind (Bug, Idea, Confusing, Other), when, and what the game added by itself (screen, mode, room code, build, fight version, platform, device, guard style, window size, browser). "Mark handled" when it's dealt with; **All** shows the handled ones too.
- **Players:** played in the last 24 hours, 7 days and 30 days; new players; sessions and how long they last; how many new players **came back the next day** and **within a week**.
- **A new player's path:** of the players whose first launch was in the last 30 days, how many started the tutorial, finished it, finished a fight against a person, and placed in Ranked. The biggest drop is the place to work on.
- **Modes:** how often each is played, by how many people, fights finished, average minutes, and how often players left early or lost the connection.
- **Where it runs:** browser, desktop app and Steam Deck, with typical and low frame rates. Low frame rates on the Deck mean the Resolution or Frame rate settings need a better default.
- **Online play:** input delay, how often the netcode corrects itself (re-run frames a minute: more = laggier), fights that stalled waiting for the rival, any "out of sync", and how long people wait for a rival in Ranked and quick match.
- **Errors:** the 10 most common errors in players' games, with the last build they happened on.
- **Day by day:** the last 14 days, then the saved daily totals.
- **Download the events (CSV):** every event of the last 30 days, for a spreadsheet.

## What the game sends

Only the events in [`server/events.ts`](../server/events.ts); the server drops anything else. No names, no ranked id, no IP address. Raw events are deleted after 90 days; each day's totals are kept. Players can turn it off in **Settings → Play stats**. See [privacy.md](privacy.md) for the wording on the store page.

| Event | When | What |
|---|---|---|
| Session start | The game opens | First launch or not; browser, desktop app or Steam Deck; system and browser; mouse, controller or touch; guard style; window size; load time |
| Mode end | Back to the menu, the connection drops, or the game closes | Which mode; how it ended; minutes; fights finished and won; device and guard style; typical and low frame rate; for online fights, input delay, netcode corrections, stalls and "out of sync" |
| Session end | The game closes | How long it was open |
| Error | Something breaks | The first 200 characters of the error and where (at most 5 a session) |
| Queue wait | (sent by the server) | Ranked or quick match, seconds waited, paired or gave up |
