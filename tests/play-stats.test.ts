import { describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { FEEDBACK_MAX, FEEDBACK_PER_HOUR, MAX_BATCH, limiter, readBatch, readFeedback } from '../server/events';
import { MemoryInsights, PgInsights } from '../server/insights';
import { dayTotals, eventsCsv, playersPage, summarizePlayers } from '../server/players';
import type { PgLike } from '../server/store';
import { ModeLog, Telemetry } from '../src/telemetry';
import type { EventRow } from '../server/events';
import { Lobby } from '../server/lobby';

const INSTALL = 'a'.repeat(32), SESSION = 'b'.repeat(16);
const start = { k: 'session_start', ago: 0, first: true, platform: 'web', os: 'win', browser: 'chrome', device: 'mouse', guard: 'flick', w: 1920, h: 1080, loadMs: 900 };
const modeEnd = { k: 'mode_end', ago: 0, mode: 'endless', how: 'done', secs: 120, matches: 1, won: 0, device: 'mouse', guard: 'flick', fps: 60, fpsLow: 55 };
const batch = (events: unknown[]) => ({ install: INSTALL, session: SESSION, build: 'abc1234', events });

describe('play stats: what the server accepts', () => {
  it('takes known events, places them in time from "ago", and keeps only known fields', () => {
    const rows = readBatch(batch([{ ...start, ago: 5000, name: 'Marz', ip: '1.2.3.4' }, modeEnd]), 1_000_000);
    expect(Array.isArray(rows)).toBe(true);
    const [a, b] = rows as EventRow[];
    expect(a).toMatchObject({ at: 995_000, install: INSTALL, session: SESSION, build: 'abc1234', kind: 'session_start' });
    expect(JSON.stringify(a)).not.toContain('Marz');
    expect(JSON.stringify(a)).not.toContain('1.2.3.4');
    expect(b.data).toMatchObject({ mode: 'endless', how: 'done', matches: 1 });
  });

  it('drops events that do not fit, and refuses a batch with none that do', () => {
    const rows = readBatch(batch([modeEnd, { ...modeEnd, mode: 'poker' }, { ...modeEnd, won: 5 }, { k: 'queue_wait', ago: 0, queue: 'ranked', secs: 3, matched: true }]), 0);
    expect(rows).toHaveLength(1); // a game can't send the server's own queue waits either
    const bad: unknown[] = [
      null, {}, batch([]), batch(Array(MAX_BATCH + 1).fill(modeEnd)),
      { ...batch([modeEnd]), install: 'nope' }, { ...batch([modeEnd]), session: 'x' }, { ...batch([modeEnd]), build: '<script>' },
      batch([{ ...modeEnd, ago: -1 }]), batch([{ ...modeEnd, ago: 2 * 86400e3 }]), batch([{ ...start, w: 1.5 }]),
    ];
    for (const b of bad) expect(typeof readBatch(b, 0), JSON.stringify(b)?.slice(0, 80)).toBe('string');
  });

  it('netcode numbers only come with online modes', () => {
    const net = { delay: 3, rerunPerMin: 40, stallFrames: 0, desync: false };
    expect(readBatch(batch([{ ...modeEnd, mode: 'ranked', net }]), 0)).toHaveLength(1);
    expect(typeof readBatch(batch([{ ...modeEnd, mode: 'endless', net }]), 0)).toBe('string');
    expect(typeof readBatch(batch([{ ...modeEnd, mode: 'ranked', net: { ...net, delay: 99 } }]), 0)).toBe('string');
  });

  it('error messages are cut short and plain', () => {
    const rows = readBatch(batch([{ k: 'error', ago: 0, msg: 'x'.repeat(500) + '\u0007', where: 'main.ts:10' }]), 0) as EventRow[];
    expect((rows[0].data.msg as string).length).toBe(200);
  });
});

describe('feedback notes', () => {
  const note = { install: INSTALL, kind: 'bug', message: 'The parry step never finishes', context: { screen: 'main', build: 'abc1234', w: 1280, h: 800, colonyId: 7, mode: 'tutorial' } };

  it('keeps the note and only the known context', () => {
    const r = readFeedback(note);
    expect(r).toMatchObject({ kind: 'bug', message: 'The parry step never finishes', context: { screen: 'main', build: 'abc1234', w: 1280, h: 800, mode: 'tutorial' } });
    expect(JSON.stringify(r)).not.toContain('colonyId');
    expect(readFeedback({ ...note, kind: 'rant' })).toMatchObject({ kind: 'other' });
  });

  it('refuses empty, too long, or without an install', () => {
    expect(typeof readFeedback({ ...note, message: ' a ' })).toBe('string');
    expect(typeof readFeedback({ ...note, message: 'x'.repeat(FEEDBACK_MAX + 1) })).toBe('string');
    expect(typeof readFeedback({ ...note, install: 'me' })).toBe('string');
    expect(typeof readFeedback({ ...note, message: 'x'.repeat(FEEDBACK_MAX) })).toBe('object');
  });

  it('counts notes per install for the hourly limit, and marks them handled', async () => {
    let t = 0;
    const ins = new MemoryInsights(() => t);
    for (let i = 0; i < FEEDBACK_PER_HOUR; i++) await ins.addFeedback(readFeedback(note) as never);
    expect(await ins.feedbackCount(INSTALL, 0)).toBe(FEEDBACK_PER_HOUR);
    t = 3600e3 + 1;
    expect(await ins.feedbackCount(INSTALL, t - 3600e3)).toBe(0);
    await ins.setHandled(1, true);
    expect(await ins.openFeedback()).toBe(FEEDBACK_PER_HOUR - 1);
    expect((await ins.feedback(50, true)).map((n) => n.id)).not.toContain(1);
  });

  it('a limiter allows `max` per window, then refuses until it passes', () => {
    let t = 0;
    const lim = limiter(2, 1000, () => t);
    expect([lim('a'), lim('a'), lim('a'), lim('b')]).toEqual([false, false, true, false]);
    t = 1000;
    expect(lim('a')).toBe(false);
  });
});

describe('play stats: storage', () => {
  it('Postgres gets every value as a parameter', async () => {
    const seen: { text: string; values?: unknown[] }[] = [];
    const pool: PgLike = { async query(text, values) { seen.push({ text, values }); return { rows: [] }; } };
    const ins = new PgInsights(pool);
    const rows = readBatch(batch([{ k: 'error', ago: 0, msg: "'); DROP TABLE play_events; --", where: '' }]), 0) as EventRow[];
    await ins.addEvents(rows);
    await ins.addFeedback({ install: INSTALL, kind: 'bug', message: "'); DROP TABLE feedback; --", context: {} });
    expect(seen[0].text).toContain('CREATE TABLE IF NOT EXISTS play_events');
    for (const q of seen.slice(1)) expect(q.text).not.toContain('DROP');
  });

  it('memory keeps events in time order and drops old ones', async () => {
    const ins = new MemoryInsights();
    const row = (at: number): EventRow => ({ at, install: INSTALL, session: SESSION, build: 'b', kind: 'session_end', data: { secs: 1 } });
    await ins.addEvents([row(30), row(10), row(20)]);
    expect((await ins.events(0)).map((r) => r.at)).toEqual([10, 20, 30]);
    await ins.pruneEvents(15);
    expect((await ins.events(0)).map((r) => r.at)).toEqual([20, 30]);
  });

  it('the CSV never starts a cell with a spreadsheet formula', () => {
    const csv = eventsCsv([{ at: 0, install: INSTALL, session: SESSION, build: 'b', kind: 'error', data: { msg: '=HYPERLINK("x")' } }]);
    expect(csv).not.toMatch(/,=/);
  });
});

describe('play stats: the numbers on the Players page', () => {
  const DAY = 86400e3, now = 20 * DAY + 12 * 3600e3;
  const ev = (install: string, day: number, kind: EventRow['kind'], data: Record<string, unknown>, session = install.slice(0, 16)): EventRow =>
    ({ at: day * DAY + 3600e3, install, session, build: 'b', kind, data });
  const id = (c: string) => c.repeat(32);
  const ss = (first: boolean, platform = 'web') => ({ first, platform, os: 'win', browser: 'chrome', device: 'mouse', guard: 'flick', w: 1, h: 1, loadMs: 1 });
  const me = (mode: string, how: string, matches = 0, net?: object) => ({ mode, how, secs: 60, matches, won: 0, device: 'mouse', guard: 'flick', fps: 60, fpsLow: 50, ...(net ? { net } : {}) });
  const events: EventRow[] = [
    // a: new on day 10, back on day 11; tutorial, then 5 ranked fights.
    ev(id('a'), 10, 'session_start', ss(true)), ev(id('a'), 10, 'mode_end', me('tutorial', 'done')),
    ev(id('a'), 11, 'session_start', ss(false)), ev(id('a'), 11, 'mode_end', me('ranked', 'done', 5, { delay: 3, rerunPerMin: 20, stallFrames: 0, desync: false })),
    // b: new on day 10 on a Steam Deck, left the tutorial, never came back.
    ev(id('b'), 10, 'session_start', ss(true, 'deck')), ev(id('b'), 10, 'mode_end', me('tutorial', 'left')),
    ev(id('b'), 10, 'error', { msg: 'boom', where: 'main.ts:1' }),
    // c: an old player (not new in the window), playing today.
    ev(id('c'), 20, 'session_start', ss(false)), ev(id('c'), 20, 'mode_end', me('endless', 'done', 1)),
    ev(null as unknown as string, 20, 'queue_wait', { queue: 'ranked', secs: 12, matched: true }, ''),
  ];

  it('counts players, returns, the new player path, modes, platforms and errors', () => {
    const st = summarizePlayers(events, now);
    expect(st.active).toEqual({ day: 1, week: 1, month: 3 });
    expect(st.returns.d1).toEqual([1, 2]);
    expect(st.returns.d7).toEqual([1, 2]);
    expect(st.funnel.map((f) => f.n)).toEqual([2, 2, 1, 1, 1]);
    expect(st.modes.find((m) => m.mode === 'tutorial')).toMatchObject({ plays: 2, players: 2, left: 1 });
    expect(st.platforms.map((p) => p.platform).sort()).toEqual(['deck', 'web']);
    expect(st.online[0]).toMatchObject({ mode: 'ranked', delay: 3 });
    expect(st.queues[0]).toMatchObject({ queue: 'ranked', waits: 1, medianSecs: 12 });
    expect(st.errors[0]).toMatchObject({ msg: 'boom', n: 1, installs: 1 });
    expect(dayTotals(events.filter((e) => Math.floor(e.at / DAY) === 10))).toMatchObject({ players: 2, newInstalls: 2, sessions: 2, modes: { tutorial: 2 } });
  });

  it('draws the page with notes escaped', () => {
    const html = playersPage(summarizePlayers(events, now), [{ id: 1, at: 0, install: INSTALL, kind: 'bug', message: '<img src=x onerror=alert(1)>', context: {}, handled: false }], 1, false, [], 'abc1234');
    expect(html).toContain('Feedback (1 open)');
    expect(html).toContain('&#60;img');
    expect(html).not.toContain('<img src=x');
  });
});

describe('play stats: the game side', () => {
  it('ModeLog counts fights and wins, measures frame rate, and ends a mode when another starts', () => {
    let t = 0;
    const out: Record<string, unknown>[] = [];
    const log = new ModeLog((d) => out.push(d), () => t);
    const who = { device: 'mouse' as const, guard: 'flick' as const };
    for (let i = 0; i < 120; i++) { t += 1000 / 60; log.frame('endless', 1 / 60, { over: i >= 100, won: false }, who); }
    log.frame('training', 1 / 60, null, who); // a different mode: endless ends as 'left'
    expect(out[0]).toMatchObject({ mode: 'endless', how: 'left', secs: 2, matches: 1, won: 0, fps: 60 });
    expect(out[0].net).toBeUndefined();
    log.netNote = () => ({ delay: 2, rerunPerMin: 0, stallFrames: 0, desync: false });
    log.end('closed', who);
    expect(out[1]).toMatchObject({ mode: 'training', how: 'closed' });
    expect(out[1].net).toBeUndefined(); // netcode numbers only for online modes
  });

  it('Telemetry sends nothing when play stats are off, and batches when on', () => {
    let on = false;
    const sent: string[] = [];
    const tel = new Telemetry('https://x', 'dev', () => on, (_u, b) => sent.push(b), () => 0);
    tel.track('session_end', { secs: 1 });
    tel.flush();
    expect(sent).toHaveLength(0);
    expect(tel.pending).toBe(0);
    on = true;
    for (let i = 0; i < 45; i++) tel.track('error', { msg: `e${i}`, where: '' }); // at most 5 errors a session
    tel.track('session_end', { secs: 2 });
    tel.flush();
    const all = sent.flatMap((b) => JSON.parse(b).events);
    expect(all.filter((e: { k: string }) => e.k === 'error')).toHaveLength(5);
    expect(all.at(-1)).toMatchObject({ k: 'session_end', secs: 2, ago: 0 });
    expect(readBatch(JSON.parse(sent[0]), 0)).toHaveLength(all.length); // what the game sends, the server accepts
  });
});

describe('play stats: waiting for a rival', () => {
  it('records how long a quick-match wait took, and a wait given up', () => {
    let t = 0;
    const waits: [string, number, boolean][] = [];
    const lobby = new Lobby(Math.random, setTimeout, null, () => {}, null, () => t);
    lobby.onWait = (q, secs, matched) => waits.push([q, secs, matched]);
    const peer = () => ({ inbox: [] as unknown[], rtt: 40, send(m: unknown) { this.inbox.push(m); } });
    const a = peer(), b = peer(), c = peer();
    lobby.message(a, { t: 'quick' });
    t = 7000;
    lobby.message(b, { t: 'quick' }); // pairs with a at once
    lobby.message(c, { t: 'quick' });
    t = 12000;
    lobby.message(c, { t: 'cancel' });
    expect(waits).toEqual([['quick', 0, true], ['quick', 7, true], ['quick', 5, false]]);
  });
});

// ---------- the real server: the Players page is closed without the key ----------
const freePort = () => new Promise<number>((done) => { const s = createServer(); s.listen(0, () => { const p = (s.address() as { port: number }).port; s.close(() => done(p)); }); });

describe('the server', () => {
  it('saves notes and events, refuses too many, and keeps /players closed without the key', async () => {
    const port = await freePort(), key = 'k'.repeat(24), base = `http://127.0.0.1:${port}`;
    const env = { ...process.env, PORT: String(port), PLAYERS_KEY: key, DATABASE_URL: '' };
    const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', join(__dirname, '..', 'server', 'index.ts')], { env, stdio: 'ignore' });
    try {
      for (let i = 0; i < 100; i++) { try { if ((await fetch(`${base}/api/health`)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
      const post = (path: string, body: unknown) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

      expect((await post('/api/events', batch([start, modeEnd]))).status).toBe(200);
      expect((await post('/api/events', batch([{ k: 'nope' }]))).status).toBe(400);
      const note = { install: INSTALL, kind: 'idea', message: 'Secret note for Marz', context: {} };
      expect((await post('/api/feedback', { ...note, message: 'x'.repeat(FEEDBACK_MAX + 1) })).status).toBe(400);
      for (let i = 0; i < FEEDBACK_PER_HOUR; i++) expect((await post('/api/feedback', note)).status).toBe(200);
      expect((await post('/api/feedback', note)).status).toBe(429);

      // Without the key: a key form, never the notes or the CSV, and marking handled is refused.
      const closed = await (await fetch(`${base}/players`)).text();
      expect(closed).toContain('name="key"');
      expect(closed).not.toContain('Secret note');
      expect((await fetch(`${base}/players/events.csv`)).status).toBe(403);
      expect((await fetch(`${base}/players/feedback`, { method: 'POST', body: 'id=1&handled=1', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status).toBe(403);
      const login = (k: string) => fetch(`${base}/players/login`, { method: 'POST', body: `key=${k}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
      expect((await login('wrong'.repeat(5))).status).toBe(403);
      const wrongCookie = await (await fetch(`${base}/players`, { headers: { cookie: 'pc_players=' + 'x'.repeat(24) } })).text();
      expect(wrongCookie).not.toContain('Secret note');

      // With the key: the page shows the notes.
      const ok = await login(key);
      expect(ok.status).toBe(303);
      const cookie = ok.headers.get('set-cookie')!.split(';')[0];
      expect(ok.headers.get('set-cookie')).toContain('HttpOnly');
      const open = await (await fetch(`${base}/players`, { headers: { cookie } })).text();
      expect(open).toContain('Secret note for Marz');
      expect(open).toContain('played in the last 24 hours'); // the stats are there too
      expect((await fetch(`${base}/players/events.csv`, { headers: { cookie } })).status).toBe(200);
    } finally { child.kill(); }
  }, 30000);
});
