// Where play stats and feedback notes are kept: Papercut's database on the hub (Postgres), or memory on
// your own PC and in tests. Raw events are deleted after KEEP_EVENTS_DAYS; each day's totals are kept
// for good in play_days, so long-term trends survive. Read only by the private /players page.

import type { EventKind, EventRow, FeedbackRecord, FeedbackRow } from './events';
import type { PgLike } from './store';

export const KEEP_EVENTS_DAYS = 90;
/** The Players page reads at most this many events. */
export const EVENTS_LIMIT = 300000;

/** One day's totals, worked out once the day is over (server/players.ts dayTotals). */
export interface DayTotals { players: number; newInstalls: number; sessions: number; minutes: number; modes: Record<string, number> }

export interface Insights {
  addEvents(rows: EventRow[]): Promise<void>;
  /** Events from `since` (ms) up to `until`, oldest first. */
  events(since: number, until?: number, kinds?: EventKind[]): Promise<EventRow[]>;
  /** Delete events older than `before` (ms). */
  pruneEvents(before: number): Promise<void>;
  addFeedback(f: FeedbackRecord, at?: number): Promise<void>;
  /** Notes from this install since `since` (ms): the hourly limit. */
  feedbackCount(install: string, since: number): Promise<number>;
  /** Newest first. */
  feedback(limit: number, openOnly: boolean): Promise<FeedbackRow[]>;
  openFeedback(): Promise<number>;
  setHandled(id: number, handled: boolean): Promise<void>;
  /** Saved day totals, newest first. `day` is 'YYYY-MM-DD' (UTC). */
  days(limit: number): Promise<{ day: string; data: DayTotals }[]>;
  putDay(day: string, data: DayTotals): Promise<void>;
}

export class MemoryInsights implements Insights {
  readonly rows: EventRow[] = [];
  readonly notes: FeedbackRow[] = [];
  readonly dayRows = new Map<string, DayTotals>();
  constructor(private now: () => number = Date.now) {}
  async addEvents(rows: EventRow[]) { this.rows.push(...rows.map((r) => ({ ...r }))); }
  async events(since: number, until = Infinity, kinds?: EventKind[]) {
    return this.rows.filter((r) => r.at >= since && r.at < until && (!kinds || kinds.includes(r.kind))).sort((a, b) => a.at - b.at).slice(-EVENTS_LIMIT);
  }
  async pruneEvents(before: number) { for (let i = this.rows.length - 1; i >= 0; i--) if (this.rows[i].at < before) this.rows.splice(i, 1); }
  async addFeedback(f: FeedbackRecord, at = this.now()) { this.notes.push({ ...f, id: this.notes.length + 1, at, handled: false }); }
  async feedbackCount(install: string, since: number) { return this.notes.filter((n) => n.install === install && n.at >= since).length; }
  async feedback(limit: number, openOnly: boolean) { return this.notes.filter((n) => !openOnly || !n.handled).slice().reverse().slice(0, limit); }
  async openFeedback() { return this.notes.filter((n) => !n.handled).length; }
  async setHandled(id: number, handled: boolean) { const n = this.notes.find((x) => x.id === id); if (n) n.handled = handled; }
  async days(limit: number) { return [...this.dayRows].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, limit).map(([day, data]) => ({ day, data })); }
  async putDay(day: string, data: DayTotals) { this.dayRows.set(day, data); }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS play_events (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL,
  install text,
  session text,
  build text NOT NULL,
  kind text NOT NULL,
  data jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS play_events_at ON play_events (at);
CREATE TABLE IF NOT EXISTS play_days (
  day date PRIMARY KEY,
  data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  install text NOT NULL,
  kind text NOT NULL,
  message text NOT NULL,
  context jsonb NOT NULL,
  handled boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS feedback_install ON feedback (install, at);
`;

export class PgInsights implements Insights {
  private ready: Promise<void> | null = null;
  constructor(private pool: PgLike) {}
  private init() {
    if (!this.ready) this.ready = this.pool.query(SCHEMA).then(() => undefined, (e) => { this.ready = null; throw e; });
    return this.ready;
  }
  setup() { return this.init(); }

  async addEvents(rows: EventRow[]) {
    if (!rows.length) return;
    await this.init();
    const v: unknown[] = [];
    const tuples = rows.map((r) => {
      v.push(new Date(r.at).toISOString(), r.install, r.session, r.build, r.kind, JSON.stringify(r.data));
      const i = v.length - 6;
      return `($${i + 1},$${i + 2},$${i + 3},$${i + 4},$${i + 5},$${i + 6})`;
    });
    await this.pool.query(`INSERT INTO play_events (at, install, session, build, kind, data) VALUES ${tuples.join(',')}`, v);
  }

  async events(since: number, until?: number, kinds?: EventKind[]) {
    await this.init();
    const v: unknown[] = [new Date(since).toISOString()], where = ['at >= $1'];
    if (until !== undefined) { v.push(new Date(until).toISOString()); where.push(`at < $${v.length}`); }
    if (kinds) { v.push(kinds); where.push(`kind = ANY($${v.length})`); }
    v.push(EVENTS_LIMIT);
    const { rows } = await this.pool.query(
      `SELECT * FROM (SELECT at, install, session, build, kind, data FROM play_events WHERE ${where.join(' AND ')} ORDER BY at DESC LIMIT $${v.length}) e ORDER BY at`, v);
    return rows.map((r) => ({
      at: new Date(r.at as string).getTime(), install: r.install as string | null, session: r.session as string | null,
      build: r.build as string, kind: r.kind as EventKind, data: r.data as Record<string, unknown>,
    }));
  }

  async pruneEvents(before: number) {
    await this.init();
    await this.pool.query('DELETE FROM play_events WHERE at < $1', [new Date(before).toISOString()]);
  }

  async addFeedback(f: FeedbackRecord, at?: number) {
    await this.init();
    await this.pool.query('INSERT INTO feedback (at, install, kind, message, context) VALUES (coalesce($1::timestamptz, now()),$2,$3,$4,$5)',
      [at === undefined ? null : new Date(at).toISOString(), f.install, f.kind, f.message, JSON.stringify(f.context)]);
  }

  async feedbackCount(install: string, since: number) {
    await this.init();
    const { rows } = await this.pool.query('SELECT count(*)::int AS n FROM feedback WHERE install = $1 AND at >= $2', [install, new Date(since).toISOString()]);
    return Number(rows[0]?.n ?? 0);
  }

  async feedback(limit: number, openOnly: boolean) {
    await this.init();
    const { rows } = await this.pool.query(
      `SELECT id, at, install, kind, message, context, handled FROM feedback ${openOnly ? 'WHERE NOT handled' : ''} ORDER BY id DESC LIMIT $1`, [limit]);
    return rows.map((r) => ({
      id: Number(r.id), at: new Date(r.at as string).getTime(), install: r.install as string, kind: r.kind as FeedbackRow['kind'],
      message: r.message as string, context: r.context as FeedbackRow['context'], handled: r.handled as boolean,
    }));
  }

  async openFeedback() {
    await this.init();
    const { rows } = await this.pool.query('SELECT count(*)::int AS n FROM feedback WHERE NOT handled');
    return Number(rows[0]?.n ?? 0);
  }

  async setHandled(id: number, handled: boolean) {
    await this.init();
    await this.pool.query('UPDATE feedback SET handled = $2 WHERE id = $1', [id, handled]);
  }

  async days(limit: number) {
    await this.init();
    const { rows } = await this.pool.query(`SELECT to_char(day, 'YYYY-MM-DD') AS day, data FROM play_days ORDER BY day DESC LIMIT $1`, [limit]);
    return rows.map((r) => ({ day: r.day as string, data: r.data as DayTotals }));
  }

  async putDay(day: string, data: DayTotals) {
    await this.init();
    await this.pool.query('INSERT INTO play_days (day, data) VALUES ($1,$2) ON CONFLICT (day) DO UPDATE SET data = $2', [day, JSON.stringify(data)]);
  }
}
