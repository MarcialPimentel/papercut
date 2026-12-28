// Play stats: what the game may send (a fixed list of events, each checked here) and in-game feedback notes.
// Anonymous: an install id is a random code made on the player's device, never linked to their name,
// ranked id or address. Anything the list doesn't know is dropped. Read on the private /players page.

/** Every way of playing, as the game names it in a mode_end event. */
export const MODES = ['ranked', 'quick', 'room', 'tournament', 'dojo_room', 'endless', 'story', 'dojo_solo', 'training', 'tutorial', 'watching', 'replay'] as const;
export type PlayMode = (typeof MODES)[number];
/** The modes fought online against another person. */
export const ONLINE_MODES: readonly PlayMode[] = ['ranked', 'quick', 'room', 'tournament', 'dojo_room'];
/** How a mode ended: played out, left from the menu, lost the connection, the rival left, a server error, or the game was closed. */
export const HOWS = ['done', 'left', 'disconnect', 'rival_left', 'error', 'closed'] as const;
export const PLATFORMS = ['web', 'desktop', 'deck'] as const;
export const OSES = ['win', 'mac', 'linux', 'android', 'ios', 'other'] as const;
export const BROWSERS = ['chrome', 'edge', 'firefox', 'safari', 'electron', 'other'] as const;
export const DEVICES = ['mouse', 'pad', 'touch'] as const;
export const GUARDS = ['flick', 'cursor', 'pad'] as const;
export const QUEUES = ['ranked', 'quick'] as const;
export const EVENT_KINDS = ['session_start', 'session_end', 'mode_end', 'error', 'queue_wait'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** At most this many events in one request. */
export const MAX_BATCH = 50;
/** An event may be sent up to a day after it happened (a game left open offline). */
const MAX_AGO = 86400e3;

/** One stored event. `install` and `session` are null for the server's own events (queue waits). */
export interface EventRow { at: number; install: string | null; session: string | null; build: string; kind: EventKind; data: Record<string, unknown> }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
const oneOf = <T extends string>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : undefined);
/** Plain short text: no control characters, trimmed and cut to `max`. */
export const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
const HEX32 = /^[0-9a-f]{32}$/, HEX16 = /^[0-9a-f]{16}$/, BUILD_RE = /^[0-9a-z]{1,12}$/;

/** The checked fields of one event, or null if it doesn't fit its kind. */
export function readEventData(kind: EventKind, d: Record<string, unknown>): Record<string, unknown> | null {
  switch (kind) {
    case 'session_start': {
      const o = {
        first: d.first === true, platform: oneOf(d.platform, PLATFORMS), os: oneOf(d.os, OSES), browser: oneOf(d.browser, BROWSERS),
        device: oneOf(d.device, DEVICES), guard: oneOf(d.guard, GUARDS), w: int(d.w, 0, 20000), h: int(d.h, 0, 20000), loadMs: int(d.loadMs, 0, 600000),
      };
      return Object.values(o).includes(undefined) ? null : o;
    }
    case 'session_end': {
      const secs = int(d.secs, 0, 2 * 86400);
      return secs === undefined ? null : { secs };
    }
    case 'mode_end': {
      const matches = int(d.matches, 0, 10000);
      const o: Record<string, unknown> = {
        mode: oneOf(d.mode, MODES), how: oneOf(d.how, HOWS), secs: int(d.secs, 0, 86400), matches,
        won: matches === undefined ? undefined : int(d.won, 0, matches), device: oneOf(d.device, DEVICES), guard: oneOf(d.guard, GUARDS),
        fps: int(d.fps, 0, 1000), fpsLow: int(d.fpsLow, 0, 1000),
      };
      if (Object.values(o).includes(undefined)) return null;
      if (d.net !== undefined) {
        if (!isObj(d.net) || !ONLINE_MODES.includes(o.mode as PlayMode)) return null;
        const n = { delay: int(d.net.delay, 0, 30), rerunPerMin: int(d.net.rerunPerMin, 0, 1e6), stallFrames: int(d.net.stallFrames, 0, 1e7), desync: d.net.desync === true };
        if (Object.values(n).includes(undefined)) return null;
        o.net = n;
      }
      return o;
    }
    case 'error': {
      const msg = clip(d.msg, 200);
      return msg ? { msg, where: clip(d.where, 120) } : null;
    }
    default: return null; // queue_wait only comes from the server itself
  }
}

/**
 * A batch of events from a game: { install, session, build, events: [{ k, ago, ...fields }] }.
 * `ago` is how long before sending it happened, so a wrong clock on the player's device doesn't matter.
 * Events that don't fit are dropped; a batch with none that fit is refused.
 */
export function readBatch(body: unknown, now: number): EventRow[] | string {
  if (!isObj(body)) return 'not a batch';
  const { install, session, build, events } = body;
  if (typeof install !== 'string' || !HEX32.test(install)) return 'bad install id';
  if (typeof session !== 'string' || !HEX16.test(session)) return 'bad session id';
  if (typeof build !== 'string' || !BUILD_RE.test(build)) return 'bad build';
  if (!Array.isArray(events) || !events.length || events.length > MAX_BATCH) return `1 to ${MAX_BATCH} events`;
  const out: EventRow[] = [];
  for (const e of events) {
    if (!isObj(e)) continue;
    const kind = oneOf(e.k, EVENT_KINDS), ago = int(e.ago, 0, MAX_AGO);
    if (!kind || ago === undefined) continue;
    const data = readEventData(kind, e);
    if (data) out.push({ at: now - ago, install, session, build, kind, data });
  }
  return out.length ? out : 'no event fits the list';
}

// ---------- feedback ----------
export const FEEDBACK_KINDS = ['bug', 'idea', 'confusing', 'other'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];
export const FEEDBACK_MAX = 1500;
/** Per install, so one tester can't flood the inbox. */
export const FEEDBACK_PER_HOUR = 10;

export interface FeedbackRecord { install: string; kind: FeedbackKind; message: string; context: Record<string, string | number> }
export interface FeedbackRow extends FeedbackRecord { id: number; at: number; handled: boolean }

/** Context the game attaches by itself: only these fields, short and plain. */
const CONTEXT: Record<string, (v: unknown) => string | number | undefined> = {
  screen: (v) => clip(v, 40) || undefined,
  mode: (v) => oneOf(v, MODES),
  room: (v) => (typeof v === 'string' && /^[A-Z]{4}$/.test(v) ? v : undefined),
  build: (v) => (typeof v === 'string' && BUILD_RE.test(v) ? v : undefined),
  fight: (v) => (typeof v === 'string' && /^[0-9a-f]{1,16}$/.test(v) ? v : undefined),
  platform: (v) => oneOf(v, PLATFORMS), os: (v) => oneOf(v, OSES), browser: (v) => oneOf(v, BROWSERS),
  device: (v) => oneOf(v, DEVICES), guard: (v) => oneOf(v, GUARDS),
  w: (v) => int(v, 0, 20000), h: (v) => int(v, 0, 20000),
  ua: (v) => clip(v, 200) || undefined,
};

export function readFeedback(body: unknown): FeedbackRecord | string {
  if (!isObj(body)) return 'Nothing to send.';
  if (typeof body.install !== 'string' || !HEX32.test(body.install)) return 'Reload the game and try again.';
  const message = typeof body.message === 'string' ? body.message.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim() : '';
  if (message.length < 3) return 'Write a few words first.';
  if (message.length > FEEDBACK_MAX) return `Please keep it under ${FEEDBACK_MAX} characters.`;
  const context: Record<string, string | number> = {};
  if (isObj(body.context)) for (const [k, read] of Object.entries(CONTEXT)) { const v = read(body.context[k]); if (v !== undefined) context[k] = v; }
  return { install: body.install, kind: oneOf(body.kind, FEEDBACK_KINDS) ?? 'other', message, context };
}

/** A fixed-window counter: at most `max` per key per `ms`. */
export function limiter(max: number, ms: number, now: () => number = Date.now) {
  const seen = new Map<string, { n: number; until: number }>();
  return (key: string) => {
    const t = now();
    if (seen.size > 50000) for (const [k, v] of seen) if (v.until <= t) seen.delete(k);
    const s = seen.get(key);
    if (!s || s.until <= t) { seen.set(key, { n: 1, until: t + ms }); return false; }
    return ++s.n > max;
  };
}
