// Where finished matches and Endless runs are kept. On the hub: Papercut's database on the shared
// Postgres (DATABASE_URL). Without one (your own PC, tests): in memory, gone on restart.
// No personal data: rules, results, counts, guard styles, and each match's inputs (deleted after 90 days).
// Online matches also keep both players' ids (hashes of a random token) and shown names, for each player's replays.

import type { MatchTally } from '../src/sim/tally';
import type { MatchCfg } from '../src/sim/config';
import type { GuardStyle, InputLog, MatchMode, MatchRecord } from './referee';
import { PLACEMENT, type Rating } from './rating';
import type { TutorialRecord } from './tutorial';
import { MemoryInsights, PgInsights, type Insights } from './insights';

export interface EndlessRecord {
  guard: GuardStyle;
  /** Bots cut before the run ended. */
  bots: number;
  /** How the last round ended ('K.O.', 'Counter cut', 'Time') and, for a counter cut, why. */
  how: string;
  why: '' | 'wind' | 'miss';
  tally: MatchTally;
  /** How long the run lasted, in frames (the leaderboard's tie-break: faster is better). */
  frames: number;
  /** The player's id, when the run counts for the leaderboard. */
  player?: string;
}

/** The leaderboard's time windows: the last 24 hours, the last 7 days, or all time. */
export type Period = 'day' | 'week' | 'all';
export const PERIODS: Period[] = ['day', 'week', 'all'];
const periodMs: Record<Period, number> = { day: 86400e3, week: 7 * 86400e3, all: Infinity };
/** One player's best run in a window. */
export interface BoardRow { player: string; name: string; bots: number; frames: number }
/** How many places the leaderboard shows. */
export const BOARD_SIZE = 100;
const better = (a: { bots: number; frames: number }, b: { bots: number; frames: number }) => a.bots > b.bots || (a.bots === b.bots && a.frames < b.frames);

/** A ranked player. `id` is a hash of the secret token the browser keeps (the token itself is never stored). */
export interface Player extends Rating { id: string; name: string; games: number; wins: number }

export type RulesFilter = 'standard' | 'custom' | 'all';
export type GuardFilter = 'any' | 'flick' | 'cursor' | 'pad';
export interface Filter { build: string; rules: RulesFilter; guard: GuardFilter }

/** A match as the stats page reads it (no inputs). */
export interface MatchRow { build: string; mode: MatchMode; standard: boolean; guard: [GuardStyle, GuardStyle]; winner: number | null; tally: MatchTally }
export interface EndlessRow { build: string; guard: GuardStyle; bots: number; how: string; why: string; tally: MatchTally }
/** A tutorial report as the stats page reads it. */
export type TutorialRow = TutorialRecord & { build: string };

/** One of a player's recent fights, for their Replays list. */
export interface ReplayRow { n: number; at: number; mode: MatchMode; seat: 0 | 1; names: [string, string]; winner: number | null; fight: string }
/** Everything needed to play a fight back. */
export interface ReplayData {
  n: number; at: number; mode: MatchMode; cfg: MatchCfg; start: number; inputs: InputLog; frames: number | null;
  names: [string, string]; looks: [string, string]; winner: number | null; fight: string;
}
/** How many replays a player's list shows. */
export const REPLAYS = 20;

/** Inputs are kept this long, then dropped (the match summary stays). */
export const KEEP_INPUTS_DAYS = 90;
/** The stats page reads at most this many of the latest matches (and runs). */
export const READ_LIMIT = 20000;

export interface Store {
  readonly kind: 'postgres' | 'memory';
  /** Play stats and feedback notes (server/insights.ts). */
  readonly insights: Insights;
  /** Make the tables (Postgres). Throws if the database can't be reached. */
  setup(): Promise<void>;
  /** Does the database answer a trivial query within `ms`? */
  ping(ms: number): Promise<boolean>;
  addMatch(build: string, r: MatchRecord): Promise<void>;
  addEndless(build: string, r: EndlessRecord): Promise<void>;
  matches(f: Filter): Promise<MatchRow[]>;
  endless(f: Filter): Promise<EndlessRow[]>;
  /** Where a player got to in the tutorial (sent when a tutorial ends). */
  addTutorial(build: string, r: TutorialRecord): Promise<void>;
  tutorial(f: Filter): Promise<TutorialRow[]>;
  builds(): Promise<string[]>;
  /** A player's latest fights that can still be played back (newest first). */
  replaysOf(player: string, limit: number): Promise<ReplayRow[]>;
  /** One fight to play back (null: unknown, or its inputs were dropped). */
  replay(n: number): Promise<ReplayData | null>;
  /** Drop inputs older than KEEP_INPUTS_DAYS. */
  prune(): Promise<void>;
  /** Each player's best run in the window, best first. */
  board(period: Period, limit: number): Promise<BoardRow[]>;
  /** A player's place and best run in the window (null: no run there). */
  place(player: string, period: Period): Promise<{ place: number; bots: number } | null>;
  player(id: string): Promise<Player | null>;
  savePlayer(p: Player): Promise<void>;
  /** Ranked players who finished placement, highest rating first. */
  rankedTop(limit: number): Promise<Player[]>;
  /** A placed player's place on the ranked list (null: not placed yet). */
  rankedPlace(id: string): Promise<number | null>;
}

const guardOk = (f: GuardFilter, g: GuardStyle[]) => f === 'any' || g.every((x) => x === f);

export class MemoryStore implements Store {
  readonly kind = 'memory';
  readonly rows: (MatchRow & Omit<MatchRecord, 'inputs'> & { n: number; at: number; inputs: InputLog | null })[] = [];
  readonly runs: (EndlessRow & { at: number; frames: number; player?: string })[] = [];
  readonly players = new Map<string, Player>();
  readonly tutorials: TutorialRow[] = [];
  readonly insights: MemoryInsights;
  constructor(private now: () => number = Date.now) { this.insights = new MemoryInsights(now); }

  async setup() {}
  async ping() { return true; }

  async addMatch(build: string, r: MatchRecord) {
    this.rows.push({ ...r, build, n: this.rows.length + 1, at: this.now() });
  }
  async replaysOf(player: string, limit: number) {
    const out: ReplayRow[] = [];
    for (let i = this.rows.length - 1; i >= 0 && out.length < limit; i--) {
      const r = this.rows[i], seat = r.players?.indexOf(player) ?? -1;
      if (!player || seat < 0 || !r.inputs || !r.fight) continue;
      out.push({ n: r.n, at: r.at, mode: r.mode, seat: seat as 0 | 1, names: r.names ?? ['Kami', 'Sumi'], winner: r.winner, fight: r.fight });
    }
    return out;
  }
  async replay(n: number): Promise<ReplayData | null> {
    const r = this.rows.find((x) => x.n === n);
    if (!r?.inputs || !r.fight) return null;
    return { n, at: r.at, mode: r.mode, cfg: r.cfg, start: r.start, inputs: r.inputs, frames: r.frames, names: r.names ?? ['Kami', 'Sumi'], looks: r.looks ?? ['', ''], winner: r.winner, fight: r.fight };
  }
  async addEndless(build: string, r: EndlessRecord) { this.runs.push({ build, ...r, at: this.now() }); }
  private best(period: Period): BoardRow[] {
    const since = this.now() - periodMs[period], top = new Map<string, BoardRow>();
    for (const r of this.runs) {
      if (!r.player || r.at < since) continue;
      const cur = top.get(r.player);
      if (!cur || better(r, cur)) top.set(r.player, { player: r.player, name: this.players.get(r.player)?.name ?? '', bots: r.bots, frames: r.frames });
    }
    return [...top.values()].sort((a, b) => (better(a, b) ? -1 : better(b, a) ? 1 : 0));
  }
  async board(period: Period, limit: number) { return this.best(period).slice(0, limit); }
  async place(player: string, period: Period) {
    const all = this.best(period), i = all.findIndex((r) => r.player === player);
    return i < 0 ? null : { place: i + 1, bots: all[i].bots };
  }
  async matches(f: Filter) {
    return this.rows
      .filter((m) => (!f.build || m.build === f.build) && (f.rules === 'all' || m.standard === (f.rules === 'standard')) && guardOk(f.guard, m.guard))
      .slice(-READ_LIMIT);
  }
  async endless(f: Filter) {
    return this.runs.filter((r) => (!f.build || r.build === f.build) && guardOk(f.guard, [r.guard])).slice(-READ_LIMIT);
  }
  async addTutorial(build: string, r: TutorialRecord) { this.tutorials.push({ build, ...r }); }
  async tutorial(f: Filter) {
    return this.tutorials.filter((r) => (!f.build || r.build === f.build) && guardOk(f.guard, [r.guard])).slice(-READ_LIMIT);
  }
  async builds() { return [...new Set([...this.rows, ...this.runs].map((r) => r.build))].reverse(); }
  async player(id: string) { const p = this.players.get(id); return p ? { ...p } : null; }
  async savePlayer(p: Player) { this.players.set(p.id, { ...p }); }
  private ranked() { return [...this.players.values()].filter((p) => p.games >= PLACEMENT).sort((a, b) => b.rating - a.rating || (a.id < b.id ? -1 : 1)); }
  async rankedTop(limit: number) { return this.ranked().slice(0, limit).map((p) => ({ ...p })); }
  async rankedPlace(id: string) { const i = this.ranked().findIndex((p) => p.id === id); return i < 0 ? null : i + 1; }
  async prune() {
    const cut = this.now() - KEEP_INPUTS_DAYS * 86400e3;
    for (const r of this.rows) if (r.at < cut) r.inputs = null;
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS matches (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  build text NOT NULL,
  mode text NOT NULL,
  standard boolean NOT NULL,
  cfg jsonb NOT NULL,
  guard0 text NOT NULL,
  guard1 text NOT NULL,
  winner smallint,
  tally jsonb NOT NULL,
  start integer NOT NULL,
  inputs jsonb
);
CREATE INDEX IF NOT EXISTS matches_build ON matches (build);
CREATE TABLE IF NOT EXISTS endless_runs (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  build text NOT NULL,
  guard text NOT NULL,
  bots integer NOT NULL,
  how text NOT NULL,
  why text NOT NULL,
  tally jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS endless_build ON endless_runs (build);
ALTER TABLE matches ADD COLUMN IF NOT EXISTS player0 text;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS player1 text;
ALTER TABLE endless_runs ADD COLUMN IF NOT EXISTS frames integer;
ALTER TABLE endless_runs ADD COLUMN IF NOT EXISTS player text;
CREATE INDEX IF NOT EXISTS endless_player ON endless_runs (player, bots DESC, frames) WHERE player IS NOT NULL;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS frames integer;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS names jsonb;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS looks jsonb;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS fight text;
CREATE INDEX IF NOT EXISTS matches_player0 ON matches (player0, id DESC) WHERE player0 IS NOT NULL;
CREATE INDEX IF NOT EXISTS matches_player1 ON matches (player1, id DESC) WHERE player1 IS NOT NULL;
CREATE TABLE IF NOT EXISTS tutorial_runs (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  build text NOT NULL,
  guard text NOT NULL,
  finished boolean NOT NULL,
  steps jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS tutorial_build ON tutorial_runs (build);
CREATE TABLE IF NOT EXISTS players (
  id text PRIMARY KEY,
  name text NOT NULL,
  rating double precision NOT NULL,
  rd double precision NOT NULL,
  vol double precision NOT NULL,
  games integer NOT NULL,
  wins integer NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
`;

/** Minimal slice of pg's Pool that the store uses (so tests can stand in for it). */
export interface PgLike { query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }

export class PgStore implements Store {
  readonly kind = 'postgres';
  private ready: Promise<void> | null = null;
  readonly insights: PgInsights;
  constructor(private pool: PgLike) { this.insights = new PgInsights(pool); }

  /** Make the tables on first use; if the database is down, try again on the next call. */
  private init() {
    if (!this.ready) this.ready = this.pool.query(SCHEMA).then(() => undefined, (e) => { this.ready = null; throw e; });
    return this.ready;
  }

  setup() { return this.init().then(() => this.insights.setup()); }

  async ping(ms: number) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<false>((done) => { timer = setTimeout(() => done(false), ms); });
    const answer = this.pool.query('SELECT 1').then(() => true, () => false);
    try { return await Promise.race([answer, late]); } finally { clearTimeout(timer); }
  }

  async addMatch(build: string, r: MatchRecord) {
    await this.init();
    await this.pool.query(
      `INSERT INTO matches (build, mode, standard, cfg, guard0, guard1, winner, tally, start, inputs, player0, player1, frames, names, looks, fight)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [build, r.mode, r.standard, JSON.stringify(r.cfg), r.guard[0], r.guard[1], r.winner, JSON.stringify(r.tally), r.start, JSON.stringify(r.inputs),
        r.players?.[0] || null, r.players?.[1] || null, r.frames, r.names ? JSON.stringify(r.names) : null, r.looks ? JSON.stringify(r.looks) : null, r.fight ?? null],
    );
  }

  async replaysOf(player: string, limit: number): Promise<ReplayRow[]> {
    await this.init();
    // Two indexed halves (as player 0, as player 1), merged: faster than one OR over both columns.
    const { rows } = await this.pool.query(
      `SELECT * FROM (
         (SELECT id, at, mode, 0 AS seat, names, winner, fight FROM matches WHERE player0 = $1 AND inputs IS NOT NULL AND fight IS NOT NULL ORDER BY id DESC LIMIT $2)
         UNION ALL
         (SELECT id, at, mode, 1 AS seat, names, winner, fight FROM matches WHERE player1 = $1 AND inputs IS NOT NULL AND fight IS NOT NULL ORDER BY id DESC LIMIT $2)
       ) m ORDER BY id DESC LIMIT $2`, [player, limit]);
    return rows.map((r) => ({
      n: Number(r.id), at: new Date(r.at as string).getTime(), mode: r.mode as MatchMode, seat: Number(r.seat) as 0 | 1,
      names: (r.names as [string, string] | null) ?? ['Kami', 'Sumi'], winner: r.winner as number | null, fight: r.fight as string,
    }));
  }

  async replay(n: number): Promise<ReplayData | null> {
    await this.init();
    const { rows } = await this.pool.query(
      'SELECT id, at, mode, cfg, start, inputs, frames, names, looks, winner, fight FROM matches WHERE id = $1 AND inputs IS NOT NULL AND fight IS NOT NULL', [n]);
    const r = rows[0];
    if (!r) return null;
    return {
      n: Number(r.id), at: new Date(r.at as string).getTime(), mode: r.mode as MatchMode, cfg: r.cfg as MatchCfg, start: r.start as number,
      inputs: r.inputs as InputLog, frames: (r.frames as number | null) ?? null, names: (r.names as [string, string] | null) ?? ['Kami', 'Sumi'],
      looks: (r.looks as [string, string] | null) ?? ['', ''], winner: r.winner as number | null, fight: r.fight as string,
    };
  }

  async addEndless(build: string, r: EndlessRecord) {
    await this.init();
    await this.pool.query('INSERT INTO endless_runs (build, guard, bots, how, why, tally, frames, player) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [build, r.guard, r.bots, r.how, r.why, JSON.stringify(r.tally), r.frames, r.player ?? null]);
  }

  /** Each player's best run since the window opened (SQL shared by board and place). */
  private static BEST = `
    SELECT DISTINCT ON (player) player, bots, frames FROM endless_runs
    WHERE player IS NOT NULL AND frames IS NOT NULL AND at > now() - $1::interval
    ORDER BY player, bots DESC, frames ASC, id ASC`;
  private static window = (p: Period) => (p === 'day' ? '1 day' : p === 'week' ? '7 days' : '1000 years');

  async board(period: Period, limit: number): Promise<BoardRow[]> {
    await this.init();
    const { rows } = await this.pool.query(
      `WITH best AS (${PgStore.BEST}) SELECT b.player, coalesce(p.name, '') AS name, b.bots, b.frames
       FROM best b LEFT JOIN players p ON p.id = b.player ORDER BY b.bots DESC, b.frames ASC LIMIT $2`,
      [PgStore.window(period), limit]);
    return rows as unknown as BoardRow[];
  }

  async place(player: string, period: Period) {
    await this.init();
    const { rows } = await this.pool.query(
      `WITH best AS (${PgStore.BEST})
       SELECT (SELECT count(*) FROM best o WHERE o.bots > me.bots OR (o.bots = me.bots AND o.frames < me.frames))::int + 1 AS place, me.bots
       FROM best me WHERE me.player = $2`,
      [PgStore.window(period), player]);
    return (rows[0] as { place: number; bots: number } | undefined) ?? null;
  }

  async matches(f: Filter): Promise<MatchRow[]> {
    await this.init();
    const where: string[] = [], v: unknown[] = [];
    if (f.build) { v.push(f.build); where.push(`build = $${v.length}`); }
    if (f.rules !== 'all') { v.push(f.rules === 'standard'); where.push(`standard = $${v.length}`); }
    if (f.guard !== 'any') { v.push(f.guard); where.push(`guard0 = $${v.length} AND guard1 = $${v.length}`); }
    v.push(READ_LIMIT);
    const { rows } = await this.pool.query(
      `SELECT build, mode, standard, guard0, guard1, winner, tally FROM matches ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT $${v.length}`, v);
    return rows.map((r) => ({
      build: r.build as string, mode: r.mode as MatchMode, standard: r.standard as boolean,
      guard: [r.guard0 as GuardStyle, r.guard1 as GuardStyle], winner: r.winner as number | null, tally: r.tally as MatchTally,
    }));
  }

  async endless(f: Filter): Promise<EndlessRow[]> {
    await this.init();
    const where: string[] = [], v: unknown[] = [];
    if (f.build) { v.push(f.build); where.push(`build = $${v.length}`); }
    if (f.guard !== 'any') { v.push(f.guard); where.push(`guard = $${v.length}`); }
    v.push(READ_LIMIT);
    const { rows } = await this.pool.query(
      `SELECT build, guard, bots, how, why, tally FROM endless_runs ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT $${v.length}`, v);
    return rows as unknown as EndlessRow[];
  }

  async addTutorial(build: string, r: TutorialRecord) {
    await this.init();
    await this.pool.query('INSERT INTO tutorial_runs (build, guard, finished, steps) VALUES ($1,$2,$3,$4)',
      [build, r.guard, r.finished, JSON.stringify(r.steps)]);
  }

  async tutorial(f: Filter): Promise<TutorialRow[]> {
    await this.init();
    const where: string[] = [], v: unknown[] = [];
    if (f.build) { v.push(f.build); where.push(`build = $${v.length}`); }
    if (f.guard !== 'any') { v.push(f.guard); where.push(`guard = $${v.length}`); }
    v.push(READ_LIMIT);
    const { rows } = await this.pool.query(
      `SELECT build, guard, finished, steps FROM tutorial_runs ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT $${v.length}`, v);
    return rows as unknown as TutorialRow[];
  }

  async builds() {
    await this.init();
    const { rows } = await this.pool.query(
      `SELECT build, max(at) AS last FROM (SELECT build, at FROM matches UNION ALL SELECT build, at FROM endless_runs) b GROUP BY build ORDER BY last DESC LIMIT 50`);
    return rows.map((r) => r.build as string);
  }

  async player(id: string): Promise<Player | null> {
    await this.init();
    const { rows } = await this.pool.query('SELECT id, name, rating, rd, vol, games, wins FROM players WHERE id = $1', [id]);
    return (rows[0] as unknown as Player | undefined) ?? null;
  }

  async rankedTop(limit: number): Promise<Player[]> {
    await this.init();
    const { rows } = await this.pool.query(
      'SELECT id, name, rating, rd, vol, games, wins FROM players WHERE games >= $1 ORDER BY rating DESC, id ASC LIMIT $2', [PLACEMENT, limit]);
    return rows as unknown as Player[];
  }

  async rankedPlace(id: string): Promise<number | null> {
    await this.init();
    const { rows } = await this.pool.query(
      `SELECT (SELECT count(*) FROM players o WHERE o.games >= $1 AND (o.rating > me.rating OR (o.rating = me.rating AND o.id < me.id)))::int + 1 AS place
       FROM players me WHERE me.id = $2 AND me.games >= $1`, [PLACEMENT, id]);
    return (rows[0] as { place: number } | undefined)?.place ?? null;
  }

  async savePlayer(p: Player) {
    await this.init();
    await this.pool.query(
      `INSERT INTO players (id, name, rating, rd, vol, games, wins) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET name = $2, rating = $3, rd = $4, vol = $5, games = $6, wins = $7, at = now()`,
      [p.id, p.name, p.rating, p.rd, p.vol, p.games, p.wins]);
  }

  async prune() {
    await this.init();
    await this.pool.query(`UPDATE matches SET inputs = NULL WHERE inputs IS NOT NULL AND at < now() - interval '${KEEP_INPUTS_DAYS} days'`);
  }
}

/** The store for this server: Postgres when DATABASE_URL is set, otherwise memory. */
export async function openStore(url = process.env.DATABASE_URL): Promise<Store> {
  if (!url) return new MemoryStore();
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  pool.on('error', (e) => console.error('Database connection error:', e.message));
  return new PgStore(pool);
}
