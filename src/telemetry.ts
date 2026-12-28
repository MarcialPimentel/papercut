// Anonymous play stats (docs/privacy.md): which modes people play, for how long, how they end, how the game
// runs, and errors. Each install gets a random code (papercut.install, kept on this device only, never linked
// to a name or the ranked id). Events wait in a queue and go to the server in small batches; nothing is sent
// when the player turns "Play stats" off in Settings. The server checks every field (server/events.ts).

import { desktop, store } from './store';

export const INSTALL_KEY = 'papercut.install';
export const STATS_KEY = 'papercut.stats';

export type PlayMode = 'ranked' | 'quick' | 'room' | 'tournament' | 'dojo_room' | 'endless' | 'story' | 'dojo_solo' | 'training' | 'tutorial' | 'watching' | 'replay';
export type How = 'done' | 'left' | 'disconnect' | 'rival_left' | 'error' | 'closed';
export type Device = 'mouse' | 'pad' | 'touch';
export type GuardStyle = 'flick' | 'cursor' | 'pad';
/** The modes fought online against another person (only these carry netcode numbers). */
export const ONLINE_MODES: readonly PlayMode[] = ['ranked', 'quick', 'room', 'tournament', 'dojo_room'];
export interface NetNote { delay: number; rerunPerMin: number; stallFrames: number; desync: boolean }

const hex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Is sending play stats on? (On unless the player turned it off.) */
export const statsOn = () => store.get(STATS_KEY) !== 'off';
export const setStatsOn = (on: boolean) => store.set(STATS_KEY, on ? 'on' : 'off');

/** This install's random code, and whether it was just made (the first launch). */
export function installId(): { id: string; first: boolean } {
  const old = store.get(INSTALL_KEY);
  if (old && /^[0-9a-f]{32}$/.test(old)) return { id: old, first: false };
  const id = hex(16);
  store.set(INSTALL_KEY, id);
  return { id, first: true };
}

/** Where the game runs: the browser, the desktop app, or the desktop app on a Steam Deck (Linux at 1280×800). */
export function platform(): 'web' | 'desktop' | 'deck' {
  if (!desktop) return 'web';
  return desktop.platform === 'linux' && screen.width === 1280 && screen.height === 800 ? 'deck' : 'desktop';
}
export function osName(ua = navigator.userAgent): 'win' | 'mac' | 'linux' | 'android' | 'ios' | 'other' {
  if (desktop) return desktop.platform === 'win32' ? 'win' : desktop.platform === 'darwin' ? 'mac' : desktop.platform === 'linux' ? 'linux' : 'other';
  return /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : /Windows/i.test(ua) ? 'win' : /Mac OS/i.test(ua) ? 'mac' : /Linux|CrOS/i.test(ua) ? 'linux' : 'other';
}
export function browserName(ua = navigator.userAgent): 'chrome' | 'edge' | 'firefox' | 'safari' | 'electron' | 'other' {
  if (desktop || /Electron/i.test(ua)) return 'electron';
  return /Edg\//.test(ua) ? 'edge' : /Firefox\//.test(ua) ? 'firefox' : /Chrome\//.test(ua) ? 'chrome' : /Safari\//.test(ua) ? 'safari' : 'other';
}

type Event = { k: string; t: number } & Record<string, unknown>;
/** Send when this many are waiting, or every FLUSH_MS, and when the page closes. */
const BATCH = 40, FLUSH_MS = 30e3, MAX_QUEUE = 200;
/** Errors sent per session at most (a broken frame loop would otherwise send one every frame). */
const MAX_ERRORS = 5;

export class Telemetry {
  readonly install: string;
  readonly first: boolean;
  readonly session = hex(8);
  private queue: Event[] = [];
  private errors = 0;
  private started: number;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private site: string, private build: string, private on: () => boolean = statsOn,
    private post: (url: string, body: string) => void = (url, body) => { fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {}); },
    private now: () => number = () => performance.now()) {
    const { id, first } = installId();
    this.install = id; this.first = first;
    this.started = now();
  }

  /** Start sending every half minute. */
  start() { if (!this.timer) this.timer = setInterval(() => this.flush(), FLUSH_MS); }

  track(k: 'session_start' | 'session_end' | 'mode_end' | 'error', data: Record<string, unknown>) {
    if (!this.on()) { this.queue = []; return; }
    if (k === 'error' && ++this.errors > MAX_ERRORS) return;
    this.queue.push({ ...data, k, t: this.now() });
    if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE);
    if (this.queue.length >= BATCH) this.flush();
  }

  /** Seconds since the game started. */
  get secs() { return Math.round((this.now() - this.started) / 1000); }

  flush() {
    if (!this.on()) { this.queue = []; return; }
    while (this.queue.length) {
      const batch = this.queue.splice(0, BATCH), t = this.now();
      const events = batch.map(({ t: at, ...e }) => ({ ...e, ago: Math.max(0, Math.round(t - at)) }));
      this.post(`${this.site}/api/events`, JSON.stringify({ install: this.install, session: this.session, build: this.build, events }));
    }
  }

  /** The waiting events (for tests). */
  get pending() { return this.queue.length; }
}

/**
 * One stretch of playing a mode, from picking it to going back to the menu (rematches included):
 * how long, how many fights finished and won, and the frame rate while it ran.
 */
export class ModeLog {
  private cur: { mode: PlayMode; since: number; matches: number; won: number; over: boolean; fps: number[]; frames: number; time: number } | null = null;
  /** The netcode's numbers for the online fight on screen (read when the mode ends). */
  netNote: () => NetNote | undefined = () => undefined;

  constructor(private emit: (data: Record<string, unknown>) => void, private now: () => number = () => performance.now()) {}

  get mode() { return this.cur?.mode ?? null; }

  /**
   * Every drawn frame: the mode on screen (null in the menus), the real time since the last frame, and
   * whether the fight is over and won. A different mode ends the one before as 'left'.
   */
  frame(mode: PlayMode | null, dt: number, fight: { over: boolean; won: boolean } | null, who: { device: Device; guard: GuardStyle }) {
    if (this.cur && this.cur.mode !== mode) this.end('left', who);
    if (!mode) return;
    if (!this.cur) this.cur = { mode, since: this.now(), matches: 0, won: 0, over: false, fps: [], frames: 0, time: 0 };
    const c = this.cur;
    if (fight) {
      if (fight.over && !c.over) { c.matches++; if (fight.won) c.won++; }
      c.over = fight.over;
    }
    // Frames per second, one sample a second (at most an hour of them).
    c.frames++; c.time += dt;
    if (c.time >= 1) { if (c.fps.length < 3600) c.fps.push(c.frames / c.time); c.frames = 0; c.time = 0; }
  }

  /** The mode on screen ended (back to the menu, a lost connection, the game closing). */
  end(how: How, who: { device: Device; guard: GuardStyle }) {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    const sorted = [...c.fps].sort((a, b) => a - b);
    const at = (q: number) => (sorted.length ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]) : 0);
    const net = ONLINE_MODES.includes(c.mode) ? this.netNote() : undefined;
    this.emit({
      mode: c.mode, how, secs: Math.round((this.now() - c.since) / 1000), matches: c.matches, won: c.won,
      device: who.device, guard: who.guard, fps: at(0.5), fpsLow: at(0.05), ...(net ? { net } : {}),
    });
  }
}
