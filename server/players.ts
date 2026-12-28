// The private Players page: who plays, who comes back, which modes, how the game runs, what breaks,
// and the feedback inbox. summarizePlayers() turns play events into numbers; playersPage() draws them.
// Behind PLAYERS_KEY (server/index.ts). docs/players.md explains every number.

import { MODES, ONLINE_MODES, QUEUES, type EventRow, type FeedbackRow, type PlayMode } from './events';
import type { DayTotals } from './insights';

const DAY = 86400e3;
/** The Players page reads this much history. */
export const WINDOW_DAYS = 30;
/** Ranked placement: a player is placed after this many ranked fights. */
const PLACEMENT_FIGHTS = 5;

const dayOf = (ms: number) => Math.floor(ms / DAY);
export const dayKey = (ms: number) => new Date(dayOf(ms) * DAY).toISOString().slice(0, 10);
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const n = (v: unknown) => (typeof v === 'number' ? v : 0);

/** One day's totals (for play_days, kept after the raw events are gone). */
export function dayTotals(events: readonly EventRow[]): DayTotals {
  const players = new Set<string>(), modes: Record<string, number> = {};
  let newInstalls = 0, sessions = 0, secs = 0;
  for (const e of events) {
    if (e.install) players.add(e.install);
    if (e.kind === 'session_start') { sessions++; if (e.data.first) newInstalls++; }
    if (e.kind === 'session_end') secs += n(e.data.secs);
    if (e.kind === 'mode_end') modes[e.data.mode as string] = (modes[e.data.mode as string] ?? 0) + 1;
  }
  return { players: players.size, newInstalls, sessions, minutes: Math.round(secs / 60), modes };
}

export interface ModeStats { mode: PlayMode; plays: number; players: number; matches: number; avgMins: number; left: number; disconnect: number }
export interface PlatformStats { platform: string; players: number; sessions: number; fps: number; fpsLow: number }
export interface OnlineStats { mode: PlayMode; plays: number; delay: number; rerunPerMin: number; stalled: number; desyncs: number; disconnects: number }
export interface QueueStats { queue: string; waits: number; medianSecs: number; gaveUp: number }
export interface ErrorStats { msg: string; where: string; n: number; installs: number; build: string }
export interface PlayerStats {
  active: { day: number; week: number; month: number };
  newInstalls: { week: number; month: number };
  sessions: { week: number; medianMins: number };
  /** Of the installs first seen at least 2 (8) days ago: how many came back the next day (within a week). */
  returns: { d1: [number, number]; d7: [number, number] };
  funnel: { label: string; n: number }[];
  modes: ModeStats[];
  platforms: PlatformStats[];
  online: OnlineStats[];
  queues: QueueStats[];
  errors: ErrorStats[];
  /** The last 14 days, today first (today so far). */
  recent: { day: string; data: DayTotals }[];
}

/** Everything on the Players page from the last WINDOW_DAYS of events. */
export function summarizePlayers(events: readonly EventRow[], now: number): PlayerStats {
  const since = (days: number) => now - days * DAY;
  const activeIn = (days: number) => new Set(events.filter((e) => e.install && e.at >= since(days)).map((e) => e.install)).size;
  const starts = events.filter((e) => e.kind === 'session_start');
  const ends = events.filter((e) => e.kind === 'mode_end');

  // First launches, and every day each install played on.
  const firstDay = new Map<string, number>(), playedOn = new Map<string, Set<number>>();
  for (const e of starts) {
    if (!e.install) continue;
    if (e.data.first && !firstDay.has(e.install)) firstDay.set(e.install, dayOf(e.at));
    let set = playedOn.get(e.install);
    if (!set) playedOn.set(e.install, (set = new Set()));
    set.add(dayOf(e.at));
  }
  const today = dayOf(now);
  const d1: [number, number] = [0, 0], d7: [number, number] = [0, 0];
  for (const [id, d0] of firstDay) {
    const days = playedOn.get(id)!;
    if (d0 <= today - 2) { d1[1]++; if (days.has(d0 + 1)) d1[0]++; }
    if (d0 <= today - 8) { d7[1]++; if ([1, 2, 3, 4, 5, 6, 7].some((k) => days.has(d0 + k))) d7[0]++; }
  }

  // The path a new player takes, counted over the installs first seen in the window.
  const fresh = new Set(firstDay.keys());
  const did = (test: (e: EventRow) => boolean) => new Set(ends.filter((e) => fresh.has(e.install!) && test(e)).map((e) => e.install)).size;
  const rankedFights = new Map<string, number>();
  for (const e of ends) if (fresh.has(e.install!) && e.data.mode === 'ranked') rankedFights.set(e.install!, (rankedFights.get(e.install!) ?? 0) + n(e.data.matches));
  const funnel = [
    { label: 'First launch', n: fresh.size },
    { label: 'Started the tutorial', n: did((e) => e.data.mode === 'tutorial') },
    { label: 'Finished the tutorial', n: did((e) => e.data.mode === 'tutorial' && e.data.how === 'done') },
    { label: 'Finished a fight against a person', n: did((e) => ONLINE_MODES.includes(e.data.mode as PlayMode) && n(e.data.matches) > 0) },
    { label: `Placed in Ranked (${PLACEMENT_FIGHTS} fights)`, n: [...rankedFights.values()].filter((k) => k >= PLACEMENT_FIGHTS).length },
  ];

  const modes: ModeStats[] = MODES.map((mode) => {
    const rows = ends.filter((e) => e.data.mode === mode);
    return {
      mode, plays: rows.length, players: new Set(rows.map((e) => e.install)).size,
      matches: rows.reduce((t, e) => t + n(e.data.matches), 0),
      avgMins: rows.length ? rows.reduce((t, e) => t + n(e.data.secs), 0) / rows.length / 60 : 0,
      left: rows.filter((e) => e.data.how === 'left' || e.data.how === 'closed').length,
      disconnect: rows.filter((e) => e.data.how === 'disconnect').length,
    };
  }).filter((m) => m.plays).sort((a, b) => b.plays - a.plays);

  // Platforms: from each session's start; frame rates from the modes played in that session.
  const platformOf = new Map<string, string>();
  for (const e of starts) if (e.session) platformOf.set(e.session, e.data.platform as string);
  const platforms: PlatformStats[] = ['web', 'desktop', 'deck'].map((platform) => {
    const ss = starts.filter((e) => e.data.platform === platform);
    const played = ends.filter((e) => e.session && platformOf.get(e.session) === platform && n(e.data.fps) > 0);
    return {
      platform, players: new Set(ss.map((e) => e.install)).size, sessions: ss.length,
      fps: median(played.map((e) => n(e.data.fps))), fpsLow: median(played.map((e) => n(e.data.fpsLow))),
    };
  }).filter((p) => p.sessions);

  const online: OnlineStats[] = ONLINE_MODES.map((mode) => {
    const rows = ends.filter((e) => e.data.mode === mode && e.data.net);
    const net = rows.map((e) => e.data.net as { delay: number; rerunPerMin: number; stallFrames: number; desync: boolean });
    return {
      mode, plays: rows.length, delay: median(net.map((x) => x.delay)), rerunPerMin: median(net.map((x) => x.rerunPerMin)),
      stalled: net.filter((x) => x.stallFrames >= 60).length, desyncs: net.filter((x) => x.desync).length,
      disconnects: rows.filter((e) => e.data.how === 'disconnect').length,
    };
  }).filter((o) => o.plays);

  const waits = events.filter((e) => e.kind === 'queue_wait');
  const queues: QueueStats[] = QUEUES.map((queue) => {
    const rows = waits.filter((e) => e.data.queue === queue);
    return { queue, waits: rows.length, medianSecs: median(rows.filter((e) => e.data.matched).map((e) => n(e.data.secs))), gaveUp: rows.filter((e) => !e.data.matched).length };
  }).filter((q) => q.waits);

  const byMsg = new Map<string, ErrorStats & { ids: Set<string> }>();
  for (const e of events) {
    if (e.kind !== 'error') continue;
    const msg = String(e.data.msg), key = msg + '|' + String(e.data.where);
    let r = byMsg.get(key);
    if (!r) byMsg.set(key, (r = { msg, where: String(e.data.where), n: 0, installs: 0, build: e.build, ids: new Set() }));
    r.n++; r.build = e.build;
    if (e.install) r.ids.add(e.install);
  }
  const errors = [...byMsg.values()].map(({ ids, ...r }) => ({ ...r, installs: ids.size })).sort((a, b) => b.n - a.n).slice(0, 10);

  const recent = Array.from({ length: 14 }, (_, i) => {
    const d = today - i;
    return { day: dayKey(d * DAY), data: dayTotals(events.filter((e) => dayOf(e.at) === d)) };
  });

  return {
    active: { day: activeIn(1), week: activeIn(7), month: activeIn(30) },
    newInstalls: { week: starts.filter((e) => e.data.first && e.at >= since(7)).length, month: starts.filter((e) => e.data.first).length },
    sessions: {
      week: starts.filter((e) => e.at >= since(7)).length,
      medianMins: median(events.filter((e) => e.kind === 'session_end' && e.at >= since(7)).map((e) => n(e.data.secs) / 60)),
    },
    returns: { d1, d7 }, funnel, modes, platforms, online, queues, errors, recent,
  };
}

// ---------- the page ----------
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');
const one = (x: number) => (Math.round(x * 10) / 10).toString();
const MODE_NAMES: Record<PlayMode, string> = {
  ranked: 'Ranked', quick: 'Quick match', room: 'Friend room', tournament: 'Tournament', dojo_room: 'Dojo Defense (room)',
  endless: 'Endless', story: 'Story', dojo_solo: 'Dojo Defense (solo)', training: 'Training', tutorial: 'Tutorial', watching: 'Watching a tournament', replay: 'Replays',
};
const PLATFORM_NAMES: Record<string, string> = { web: 'Browser', desktop: 'Desktop app', deck: 'Steam Deck' };
const when = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

const STYLE = `<style>
:root{--bg:#f4efe4;--card:#fffdf7;--ink:#1d1b2e;--soft:#6b6680;--line:#d9d1bf;--red:#c8323c;--hl:#f6e27f}
@media (prefers-color-scheme:dark){:root{--bg:#16151f;--card:#211f2c;--ink:#efe9dc;--soft:#a39db3;--line:#3a3648;--red:#e5545d;--hl:#4a4320}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,sans-serif}
main{max-width:920px;margin:0 auto;padding:24px 16px 48px}h1{margin:0 0 4px;font-size:26px}h1 span{color:var(--red)}
h2{font-size:17px;margin:28px 0 8px;border-bottom:2px solid var(--ink);padding-bottom:4px}
.sub{color:var(--soft);margin:0 0 16px}
.big{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.big div{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 12px}
.big b{display:block;font-size:24px}.big small{color:var(--soft)}
table{border-collapse:collapse;width:100%;background:var(--card);border:1px solid var(--line);border-radius:8px}
th,td{padding:6px 10px;text-align:right;border-top:1px solid var(--line);vertical-align:top}th:first-child,td:first-child{text-align:left}
tr:first-child th,tr:first-child td{border-top:0}td{font-variant-numeric:tabular-nums}
.wrap{overflow-x:auto}a{color:var(--red)}p.hint{color:var(--soft);font-size:13px}
.note{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin:0 0 10px}
.note.done{opacity:.55}.note header{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:baseline;color:var(--soft);font-size:13px}
.note header b{color:var(--ink);text-transform:capitalize}.note p{margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere}
.note form{display:inline}.note button,.login button,.tabs a{font:inherit;font-size:13px;padding:3px 10px;border:1px solid var(--ink);background:var(--card);color:var(--ink);border-radius:6px;cursor:pointer;text-decoration:none}
.ctx{color:var(--soft);font-size:12px;overflow-wrap:anywhere}.tabs{display:flex;gap:8px;margin:0 0 10px}.tabs a.on{background:var(--ink);color:var(--card)}
.login{display:flex;gap:8px;max-width:420px}.login input{flex:1;font:inherit;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--card);color:var(--ink)}
.bad{color:var(--red)}
</style>`;

const head = (title: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${title}</title>${STYLE}</head><body><main>`;

/** The key form, shown until the right key is entered. */
export function loginPage(error = ''): string {
  return `${head('Papercut players')}<h1>Papercut <span>players</span></h1>
<p class="sub">Private: play stats and feedback notes. Enter the key from the server's private config (docs/players.md).</p>
<form class="login" method="post" action="/players/login"><input type="password" name="key" autocomplete="current-password" aria-label="Key" autofocus><button type="submit">Open</button></form>
${error ? `<p class="bad">${esc(error)}</p>` : ''}</main></body></html>`;
}

function table(head: string[], rows: string[][]) {
  return `<div class="wrap"><table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
const none = (what: string) => `<p class="hint">No ${what} yet.</p>`;

function noteHtml(f: FeedbackRow) {
  const c = f.context;
  const ctx = ['screen', 'mode', 'room', 'build', 'fight', 'platform', 'os', 'browser', 'device', 'guard'].filter((k) => c[k] !== undefined).map((k) => `${k} ${c[k]}`);
  if (c.w) ctx.push(`${c.w}×${c.h}`);
  return `<article class="note${f.handled ? ' done' : ''}"><header><b>${esc(f.kind)}</b><span>${when(f.at)}</span><span>player ${esc(f.install.slice(0, 6))}</span>
<form method="post" action="/players/feedback"><input type="hidden" name="id" value="${f.id}"><input type="hidden" name="handled" value="${f.handled ? 0 : 1}"><button type="submit">${f.handled ? 'Mark open' : 'Mark handled'}</button></form></header>
<p>${esc(f.message)}</p><div class="ctx">${esc(ctx.join(' · '))}${c.ua ? `<br>${esc(String(c.ua))}` : ''}</div></article>`;
}

export function playersPage(st: PlayerStats, notes: FeedbackRow[], open: number, showAll: boolean, days: { day: string; data: DayTotals }[], build: string): string {
  const funnelTop = st.funnel[0].n;
  return `${head('Papercut players')}<h1>Papercut <span>players</span></h1>
<p class="sub">Private. Anonymous play stats from the last ${WINDOW_DAYS} days (each install is a random code, never a name), and the feedback inbox. Server build ${esc(build)}. <a href="/players/events.csv">Download the events (CSV)</a></p>

<h2 id="feedback">Feedback (${open} open)</h2>
<div class="tabs"><a href="/players#feedback"${showAll ? '' : ' class="on"'}>Open</a><a href="/players?all=1#feedback"${showAll ? ' class="on"' : ''}>All</a></div>
${notes.length ? notes.map(noteHtml).join('') : `<p class="hint">${showAll ? 'No notes yet.' : 'Nothing open. Nice.'}</p>`}

<h2>Players</h2>
<div class="big">
<div><b>${st.active.day}</b><small>played in the last 24 hours</small></div>
<div><b>${st.active.week}</b><small>played in the last 7 days</small></div>
<div><b>${st.active.month}</b><small>played in the last 30 days</small></div>
<div><b>${st.newInstalls.week}</b><small>new this week (${st.newInstalls.month} in 30 days)</small></div>
<div><b>${st.sessions.week}</b><small>sessions this week, typically ${one(st.sessions.medianMins)} min</small></div>
<div><b>${pct(...st.returns.d1)}</b><small>came back the next day (${st.returns.d1[0]} of ${st.returns.d1[1]})</small></div>
<div><b>${pct(...st.returns.d7)}</b><small>came back within a week (${st.returns.d7[0]} of ${st.returns.d7[1]})</small></div>
</div>
<p class="hint">"Came back" counts new players first seen at least 2 (or 8) days ago. A player on two devices counts twice.</p>

<h2>A new player's path</h2>
${funnelTop ? table(['Step', 'Players', 'Of first launches'], st.funnel.map((f) => [esc(f.label), String(f.n), pct(f.n, funnelTop)])) : none('first launches')}
<p class="hint">Players whose first launch was in the last ${WINDOW_DAYS} days, and how far they got (in any order).</p>

<h2>Modes</h2>
${st.modes.length ? table(['Mode', 'Plays', 'Players', 'Fights finished', 'Average minutes', 'Left early', 'Lost connection'],
    st.modes.map((m) => [MODE_NAMES[m.mode], String(m.plays), String(m.players), String(m.matches), one(m.avgMins), pct(m.left, m.plays), pct(m.disconnect, m.plays)])) : none('plays')}
<p class="hint">A play runs from picking a mode to going back to the menu (rematches included). "Left early" = went back to the menu or closed the game.</p>

<h2>Where it runs</h2>
${st.platforms.length ? table(['Platform', 'Players', 'Sessions', 'Typical fps', 'Low fps (worst 5%)'],
    st.platforms.map((p) => [PLATFORM_NAMES[p.platform] ?? esc(p.platform), String(p.players), String(p.sessions), p.fps ? String(Math.round(p.fps)) : '–', p.fpsLow ? String(Math.round(p.fpsLow)) : '–'])) : none('sessions')}

<h2>Online play</h2>
${st.online.length ? table(['Mode', 'Plays', 'Input delay (frames)', 'Re-run frames a minute', 'Stalled (1 s+)', 'Out of sync', 'Lost connection'],
    st.online.map((o) => [MODE_NAMES[o.mode], String(o.plays), one(o.delay), String(Math.round(o.rerunPerMin)), pct(o.stalled, o.plays), String(o.desyncs), pct(o.disconnects, o.plays)])) : none('online plays')}
${st.queues.length ? table(['Waiting for a rival', 'Waits', 'Typical wait (s)', 'Gave up'],
    st.queues.map((q) => [q.queue === 'ranked' ? 'Ranked' : 'Quick match', String(q.waits), one(q.medianSecs), pct(q.gaveUp, q.waits)])) : ''}
<p class="hint">Medians. Re-run frames are the netcode correcting a wrong guess about the rival's buttons: more means a laggier fight.</p>

<h2>Errors</h2>
${st.errors.length ? table(['Error', 'Where', 'Times', 'Players', 'Last build'], st.errors.map((e) => [esc(e.msg), esc(e.where), String(e.n), String(e.installs), esc(e.build)])) : none('errors')}

<h2>Day by day</h2>
${table(['Day (UTC)', 'Players', 'New', 'Sessions', 'Minutes played', 'Most played'],
    [...st.recent, ...days.filter((d) => !st.recent.some((r) => r.day === d.day))].map((d) => {
      const top = Object.entries(d.data.modes).sort((a, b) => b[1] - a[1])[0];
      return [d.day, String(d.data.players), String(d.data.newInstalls), String(d.data.sessions), String(d.data.minutes), top ? `${MODE_NAMES[top[0] as PlayMode] ?? esc(top[0])} (${top[1]})` : '–'];
    }))}
<p class="hint">The last 14 days from the events, then the saved daily totals (kept after the events are deleted at 90 days).</p>
</main></body></html>`;
}

/** The events as CSV, for a spreadsheet. */
export function eventsCsv(events: readonly EventRow[]): string {
  // A leading = + - @ would make a spreadsheet run the cell as a formula, so those get a quote mark first.
  const cell = (v: unknown) => { let s = typeof v === 'string' ? v : v === null || v === undefined ? '' : JSON.stringify(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = ['at,install,session,build,kind,data'];
  for (const e of events) lines.push([new Date(e.at).toISOString(), e.install, e.session, e.build, e.kind, e.data].map(cell).join(','));
  return lines.join('\n') + '\n';
}
