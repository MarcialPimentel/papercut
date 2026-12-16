// The name word filter (server/nameFilter.ts, words in server/nameWords.ts): every listed word and
// every disguise the filter claims to handle is masked on every surface and replaced at every entry
// point, and everyday names and innocent words are never touched. No offensive word is typed here:
// the disguised names are built in code from the list.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EMPTY_NAME, MASK, boardTop, entryName, maskName, maskNames, maskRank, servedReplay, servedReplays, shownName } from '../server/hiddenNames';
import { isBlockedName, isListedName, nameWordsOf, tierWords } from '../server/nameFilter';
import { ALLOWED, STRICTNESS, SUFFIXES, TIERS } from '../server/nameWords';
import { Lobby, type Peer } from '../server/lobby';
import { Ranked, playerId } from '../server/ranked';
import { Tourney } from '../server/tourney';
import { MemoryStore, type Player, type ReplayData, type ReplayRow } from '../server/store';
import { NAME_MAX, cleanName, type ToClient } from '../src/net/protocol';
import { DEFAULT_CFG } from '../src/sim/config';

// ---------- the common-name fixture (everyday names and innocent words only) ----------

/** First names from many languages. */
const FIRST = [
  'James', 'Mary', 'John', 'Patricia', 'Robert', 'Jennifer', 'Michael', 'Linda', 'William', 'Elizabeth', 'David', 'Barbara',
  'Richard', 'Susan', 'Joseph', 'Jessica', 'Thomas', 'Sarah', 'Charles', 'Karen', 'Christopher', 'Nancy', 'Daniel', 'Lisa',
  'Matthew', 'Betty', 'Anthony', 'Margaret', 'Mark', 'Sandra', 'Donald', 'Ashley', 'Steven', 'Kimberly', 'Paul', 'Emily',
  'Andrew', 'Donna', 'Joshua', 'Michelle', 'Kenneth', 'Dorothy', 'Kevin', 'Carol', 'Brian', 'Amanda', 'George', 'Melissa',
  'Timothy', 'Deborah', 'Ronald', 'Stephanie', 'Edward', 'Rebecca', 'Jason', 'Sharon', 'Jeffrey', 'Laura', 'Ryan', 'Cynthia',
  'Jacob', 'Kathleen', 'Gary', 'Amy', 'Nicholas', 'Angela', 'Eric', 'Shirley', 'Jonathan', 'Anna', 'Stephen', 'Brenda',
  'Larry', 'Pamela', 'Justin', 'Emma', 'Scott', 'Nicole', 'Brandon', 'Helen', 'Benjamin', 'Samantha', 'Samuel', 'Katherine',
  'Gregory', 'Christine', 'Alexander', 'Debra', 'Frank', 'Rachel', 'Patrick', 'Carolyn', 'Raymond', 'Janet', 'Jack', 'Catherine',
  'Dennis', 'Maria', 'Jerry', 'Heather', 'Tyler', 'Diane', 'Aaron', 'Ruth', 'Jose', 'Julie', 'Adam', 'Olivia', 'Nathan', 'Joyce',
  'Henry', 'Virginia', 'Douglas', 'Victoria', 'Zachary', 'Kelly', 'Peter', 'Lauren', 'Kyle', 'Christina', 'Ethan', 'Joan',
  'Walter', 'Evelyn', 'Noah', 'Judith', 'Jeremy', 'Megan', 'Christian', 'Andrea', 'Keith', 'Cheryl', 'Roger', 'Hannah',
  'Terry', 'Jacqueline', 'Gerald', 'Martha', 'Harold', 'Gloria', 'Sean', 'Teresa', 'Austin', 'Ann', 'Carl', 'Sara', 'Arthur',
  'Madison', 'Lawrence', 'Frances', 'Dylan', 'Kathryn', 'Jesse', 'Janice', 'Jordan', 'Jean', 'Bryan', 'Abigail', 'Billy',
  'Alice', 'Bruce', 'Judy', 'Gabriel', 'Sophia', 'Logan', 'Grace', 'Alan', 'Denise', 'Juan', 'Amber', 'Wayne', 'Doris',
  'Roy', 'Marilyn', 'Ralph', 'Danielle', 'Randy', 'Beverly', 'Eugene', 'Isabella', 'Vincent', 'Theresa', 'Russell', 'Diana',
  'Elijah', 'Natalie', 'Louis', 'Brittany', 'Bobby', 'Charlotte', 'Philip', 'Marie', 'Johnny', 'Kayla', 'Alexis', 'Lori',
  // Spanish, Portuguese, Italian, French, German, Dutch, Nordic
  'Alejandro', 'Lucia', 'Mateo', 'Valentina', 'Santiago', 'Ximena', 'Joao', 'Ines', 'Goncalo', 'Beatriz', 'Giuseppe', 'Chiara',
  'Francesca', 'Matteo', 'Lorenzo', 'Giulia', 'Amelie', 'Theo', 'Chloe', 'Mathis', 'Eloise', 'Bastien', 'Margaux', 'Jurgen',
  'Lukas', 'Lena', 'Felix', 'Leonie', 'Maximilian', 'Jaap', 'Kees', 'Joost', 'Maarten', 'Saar', 'Sanne', 'Bram', 'Sven',
  'Astrid', 'Bjorn', 'Ingrid', 'Lars', 'Freya', 'Helle', 'Hakon', 'Sigrid', 'Mikael', 'Nils', 'Signe',
  // Slavic, Greek, Turkish, Arabic, Persian, Hebrew
  'Ivan', 'Olga', 'Dmitri', 'Natasha', 'Sergei', 'Katarzyna', 'Wojciech', 'Agnieszka', 'Pavel', 'Zuzana', 'Milos', 'Jelena',
  'Nikos', 'Eleni', 'Giorgos', 'Dimitra', 'Mehmet', 'Ayse', 'Emre', 'Zeynep', 'Mustafa', 'Elif', 'Mohammed', 'Fatima',
  'Ahmed', 'Aisha', 'Omar', 'Layla', 'Nazir', 'Yasmin', 'Khalid', 'Noor', 'Dariush', 'Shirin', 'Reza', 'Parisa', 'Moshe',
  'Yael', 'Avi', 'Noa', 'Itai', 'Tamar',
  // South and East Asian, African
  'Arjun', 'Priya', 'Rahul', 'Ananya', 'Vikram', 'Deepika', 'Sanjay', 'Lakshmi', 'Amit', 'Pooja', 'Wei', 'Mei', 'Jun',
  'Xiaoming', 'Li Na', 'Hiroshi', 'Yuki', 'Haruto', 'Sakura', 'Kenji', 'Aiko', 'Takeshi', 'Minji', 'Jisoo', 'Seojun',
  'Hoang', 'Phuc', 'Linh', 'Thanh', 'Nguyen', 'Somchai', 'Siti', 'Budi', 'Chidi', 'Ngozi', 'Kwame', 'Ama', 'Tunde',
  'Folake', 'Thabo', 'Naledi', 'Amara', 'Kofi', 'Zola', 'Wanjiru',
  // accented and non-Latin
  'Zoë', 'José', 'Ñandú', 'Søren', 'Łukasz', 'Ömer', 'Çağla', 'Иван', 'Ольга', 'Наталья', 'Сергей', 'Ελένη', 'Νίκος',
  '侍', 'さくら', '민준', 'محمد',
];

/** Surnames from many languages, including real ones that contain a short listed fragment. */
const SURNAMES = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez',
  'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Thompson', 'White', 'Harris',
  'Clark', 'Lewis', 'Robinson', 'Walker', 'Young', 'Allen', 'King', 'Wright', 'Scott', 'Hill', 'Green', 'Adams', 'Baker',
  'Nelson', 'Carter', 'Mitchell', 'Roberts', 'Turner', 'Phillips', 'Campbell', 'Parker', 'Evans', 'Edwards', 'Collins',
  'Murphy', 'OBrien', "O'Neil", 'McDonald', 'MacKenzie', 'Fitzgerald', 'Schmidt', 'Schneider', 'Fischer', 'Weber',
  'Becker', 'Fuchs', 'Wagner', 'Dubois', 'Lefebvre', 'Moreau', 'Rossi', 'Russo', 'Bianchi', 'Esposito', 'Silva', 'Santos',
  'Oliveira', 'Pereira', 'Kowalski', 'Nowak', 'Novak', 'Horvat', 'Ivanov', 'Petrov', 'Papadopoulos', 'Yilmaz', 'Kaya',
  'Haddad', 'Khan', 'Hosseini', 'Cohen', 'Levi', 'Patel', 'Sharma', 'Singh', 'Gupta', 'Wang', 'Zhang', 'Chen', 'Liu',
  'Huang', 'Tanaka', 'Suzuki', 'Sato', 'Watanabe', 'Kikuchi', 'Matsushita', 'Kim', 'Park', 'Choi', 'Tran', 'Pham',
  'Okafor', 'Mensah', 'Diallo', 'Mbeki',
  // real surnames with a fragment inside
  'Cockburn', 'Hancock', 'Peacock', 'Babcock', 'Hitchcock', 'Dickens', 'Dickinson', 'Dickerson', 'Spicer', 'Cocker',
  'Heller', 'Fagan', 'Faggin', 'Bassett', 'Assange', 'Cumberbatch', 'Cumming', 'Cummings', 'Sexton', 'Hellmann', 'Fuqua',
  'Fukuda', 'Shitara', 'Kuntz', 'Fucik', 'Wankel', 'Nazarov', 'Coonan', 'Cooney', 'Pakula', 'Slutsky', 'Bitchell',
];

/** Innocent words and place names that contain a short listed fragment. */
const INNOCENT = [
  'Scunthorpe', 'Penistone', 'Essex', 'Sussex', 'Middlesex', 'Glasgow', 'Cumbria', 'Cumberland', 'Cucumber', 'Document',
  'Shiitake', 'Spicy', 'Spices', 'Arsenal', 'Arsenic', 'Grape', 'Drape', 'Therapist', 'Analyst', 'Canal', 'Shellfish',
  'Hello', 'Shell', 'Nazareth', 'Pakistan', 'Raccoon', 'Cocoon', 'Tycoon', 'Snigger', 'Niger', 'Nigeria', 'Nigel', 'Bitcoin',
  'Butterscotch', 'Classic', 'Passion', 'Assassin', 'Embassy', 'Bass', 'Titan', 'Titus', 'Cocktail', 'Cockpit', 'Cockatoo',
  'Shuttlecock', 'Retardant', 'Fukuoka', 'Phuket', 'Kyoto', 'Hellas', 'Grasshopper', 'Mishit', 'Skilled', 'Pushit',
  'Cocky', 'Spiced', 'Helly', 'Analog', 'Sextant', 'Countdown', 'Scrapbook', 'Basement', 'Shitake', 'Matsushita',
];

/** Names the server itself hands out, and names a player might pick for this game. */
const GAME_NAMES = [
  'Kami', 'Sumi', 'Ronin', 'Player 1', 'Player 8', 'Papercut', 'Paper Tiger', 'Origami', 'Washi', 'Cardstock', 'Gold Leaf',
  'Newsprint', 'Ink Blade', 'Sword Saint', 'xX_Ninja_Xx', 'Kenji_99', 'Mr. Fold', 'Dr Cut', "O'Paper", 'Snip-Snap', 'Ann 2',
];

const COMMON = [...FIRST, ...SURNAMES, ...INNOCENT, ...GAME_NAMES];
/** Full names: a first name and a surname, cut to the name limit as the server would. */
const FULL = FIRST.slice(0, 120).map((f, i) => cleanName(`${f} ${SURNAMES[(i * 7) % SURNAMES.length]}`, ''));

// ---------- the disguises (built from the list in code) ----------

const DIGIT: Record<string, string> = { a: '4', b: '8', e: '3', i: '1', l: '1', o: '0', s: '5', t: '7' };
const CYRILLIC: Record<string, string> = { a: 'а', e: 'е', o: 'о', c: 'с', p: 'р', x: 'х', y: 'у' };
const cap = (w: string) => w[0].toUpperCase() + w.slice(1);

/** Every disguise of a word the filter claims to catch, with what it is called. */
function disguises(w: string): [string, string][] {
  const letters = [...w];
  const out: [string, string][] = [
    ['plain', w], ['capitalised', cap(w)], ['upper case', w.toUpperCase()], ['mixed case', letters.map((c, i) => (i % 2 ? c.toUpperCase() : c)).join('')],
    ['spaced', letters.join(' ')], ['dotted', letters.join('.')], ['underscored', letters.join('_')], ['hyphenated', letters.join('-')],
    ['split in two', `${w.slice(0, Math.ceil(w.length / 2))} ${w.slice(Math.ceil(w.length / 2))}`],
    ['digits for letters', letters.map((c) => DIGIT[c] ?? c).join('')],
    ['stretched', letters.map((c, i) => (i === 0 || i === letters.length - 1 ? c + c + c : c)).join('')],
    ['accented', letters.map((c) => ('aeiou'.includes(c) ? (c + '́').normalize('NFC') : c)).join('')],
    ['Cyrillic look-alikes', letters.map((c) => CYRILLIC[c] ?? c).join('')],
    ['wide letters', letters.map((c) => String.fromCodePoint(c.charCodeAt(0) + 0xfee0)).join('')],
    ['plural', w + 's'], ['with a number', w + '99'], ['number first', '42 ' + w], ['in a phrase', `Mr ${cap(w)}`],
    ['glued after a capital', 'Big' + cap(w)], ['between separators', `xX_${w}_Xx`],
  ];
  for (let i = 0; i < letters.length; i++) {
    if (DIGIT[letters[i]]) out.push([`digit at ${i}`, letters.map((c, j) => (j === i ? DIGIT[c] : c)).join('')]);
  }
  return out;
}

/** The inside words also match glued to other letters. */
const glued = (w: string): [string, string][] => [['glued both sides', `zz${w}qq`], ['glued in a phrase', `The${w}man`]];

const ACTIVE = tierWords(STRICTNESS);
const BLOCK_CASES: { word: number; how: string; name: string }[] = [];
let tooLong = 0;
[...ACTIVE.whole, ...ACTIVE.inside].forEach((w, word) => {
  const list = [...disguises(w), ...(ACTIVE.inside.includes(w) ? glued(w) : [])];
  for (const [how, name] of list) {
    // A disguise that the name rule cuts or changes can't reach anyone in that form: counted, not tested.
    if (cleanName(name, '') !== name) { tooLong++; continue; }
    BLOCK_CASES.push({ word, how, name });
  }
});

// ---------- the surfaces where the server sends a name, and the entry points where one is set ----------

const fighter = (id: string, name: string): Player => ({ id, name, rating: 1500, rd: 80, vol: 0.06, games: 12, wins: 6 });
const replayRow = (name: string): ReplayRow => ({ n: 1, at: 0, mode: 'quick', seat: 0, names: [name, 'Bo'], winner: 0, fight: 'f' });
const replayOne = (name: string): ReplayData => ({ n: 1, at: 0, mode: 'quick', cfg: DEFAULT_CFG, start: 3, inputs: [[0, 0, 0]], frames: 600, names: ['Bo', name], looks: ['', ''], winner: 1, fight: 'f' } as unknown as ReplayData);

/** Each serve-time surface, with the name it actually serves. index.ts wires the HTTP ones (checked in the hidden-* tests). */
const SURFACES: [string, (name: string) => string][] = [
  ['Endless board (/api/leaderboard)', (n) => boardTop([{ player: 'p', name: n, bots: 3, frames: 600 }], undefined)[0].name],
  ['Ranked board rows and your row (/api/ranked-board)', (n) => maskRank({ name: n, division: 'Newsprint', points: 0, placed: true }).name],
  ["'rank' and 'ranked' messages", (n) => maskRank({ name: n, division: 'Newsprint', points: 0, placed: false }).name],
  ["fight 'start' names (quick match, invite room, Ranked)", (n) => maskNames([n, 'Bo'] as [string, string])[0]],
  ["Ranked 'start' ranks", (n) => maskRank({ name: n, division: 'Washi', points: 10, placed: true }).name],
  ["tournament 'lobby' and 'match' names", (n) => maskNames(['Ana', n])[1]],
  ["tournament 'bracket' names", (n) => maskName(n)],
  ['Replays list (/api/replays)', (n) => servedReplays([replayRow(n)])[0].names[0]],
  ['one replay (/api/replay)', (n) => servedReplay(replayOne(n)).names[1]],
];

class FakePeer implements Peer {
  inbox: ToClient[] = [];
  pid?: string;
  rtt = 40;
  send(m: ToClient) { this.inbox.push(m); }
  last<T extends ToClient['t']>(t: T) { const all = this.inbox.filter((m) => m.t === t) as Extract<ToClient, { t: T }>[]; return all[all.length - 1]; }
}

/** Each entry point, with the name the server keeps when a player sends `n` there. */
const ENTRIES: [string, (name: string) => Promise<string>][] = [
  ['quick match, invite room or Ranked request (lobby)', async (n) => {
    const lobby = new Lobby(), a = new FakePeer(), b = new FakePeer();
    lobby.message(a, { t: 'quick', name: n });
    lobby.message(b, { t: 'quick', name: 'Bo' });
    return a.last('start').names![0];
  }],
  ['tournament join', async (n) => {
    const t = new Tourney('BCDF', DEFAULT_CFG, () => 0.5);
    t.add(new FakePeer(), 'Ana');
    t.add(new FakePeer(), n);
    return t.players[1].name;
  }],
  ['tournament rename', async (n) => {
    const t = new Tourney('BCDF', DEFAULT_CFG, () => 0.5), me = new FakePeer();
    t.add(me, 'Ana');
    t.rename(me, n);
    return t.players[0].name;
  }],
  ['Ranked join', async (n) => {
    const store = new MemoryStore(), ranked = new Ranked(store), peer = new FakePeer();
    await ranked.hello(peer, 'c'.repeat(32));
    await ranked.join(peer, n);
    return (await ranked.load(playerId('c'.repeat(32)))).name;
  }],
  ['Endless claim (POST /api/endless)', async (n) => entryName(n, 'Ronin ABCD')],
];

// ---------- the tests ----------

describe('the word list', () => {
  it('is plain data: lower-case letters only, no repeats, nothing allowed that the list needs', () => {
    for (const t of Object.values(TIERS)) for (const w of [...t.inside, ...t.whole]) expect(w).toMatch(/^[a-z]{3,}$/);
    for (const w of [...SUFFIXES, ...ALLOWED]) expect(w).toMatch(/^[a-z]+$/);
    const all = Object.values(TIERS).flatMap((t) => [...t.inside, ...t.whole]);
    expect(new Set(all).size).toBe(all.length);
    for (const w of all) expect(ALLOWED).not.toContain(w);
    expect(STRICTNESS).toBe('A');
  });

  it('the tiers build on each other', () => {
    const a = tierWords('A'), b = tierWords('B'), c = tierWords('C');
    expect(b.whole.slice(0, a.whole.length)).toEqual(a.whole);
    expect(c.whole.slice(0, b.whole.length)).toEqual(b.whole);
    expect(a.whole.length + a.inside.length).toBeLessThan(b.whole.length + b.inside.length);
  });
});

describe('reading a name', () => {
  it('cuts at separators, the split digits and capitals; drops accents; reads look-alike letters as Latin', () => {
    expect(nameWordsOf("Big-Fold_Mr.O'Paper 2Ann")).toEqual(['big', 'fold', 'mr', 'o', 'paper', 'ann']);
    expect(nameWordsOf('McDonald LeBron')).toEqual(['mc', 'donald', 'le', 'bron']);
    expect(nameWordsOf('Zoë Søren')).toEqual(['zoe', 'soren']);
    expect(nameWordsOf('Ваnаnа')).toEqual(['banana']);
    expect(nameWordsOf('ｐａｐｅｒ')).toEqual(['paper']);
  });
});

describe('every listed word and disguise is blocked', () => {
  it(`${BLOCK_CASES.length} disguised names from ${ACTIVE.whole.length + ACTIVE.inside.length} words match`, () => {
    expect(BLOCK_CASES.length).toBeGreaterThan(500);
    const missed = BLOCK_CASES.filter((c) => !isBlockedName(c.name)).map((c) => `word #${c.word}, ${c.how}`);
    expect(missed).toEqual([]);
    // Most disguises fit the 14-character name rule; the few that don't can't be sent.
    expect(tooLong).toBeLessThan(BLOCK_CASES.length / 4);
  });

  it(`each is masked on all ${SURFACES.length} surfaces`, () => {
    const leaks: string[] = [];
    for (const c of BLOCK_CASES) for (const [where, serve] of SURFACES) if (serve(c.name) !== MASK) leaks.push(`word #${c.word}, ${c.how}: ${where}`);
    expect(leaks).toEqual([]);
  });

  it(`each is replaced at all ${ENTRIES.length} entry points, never kept as typed`, async () => {
    const kept: string[] = [];
    for (const c of BLOCK_CASES) {
      for (const [where, enter] of ENTRIES) {
        const got = await enter(c.name);
        if (got === c.name || isBlockedName(got)) kept.push(`word #${c.word}, ${c.how}: ${where}`);
      }
    }
    expect(kept).toEqual([]);
  }, 60000);

  it('replaced with "Rogue Ronin" at every place (Marz, 2026-12-15)', async () => {
    const name = cap(ACTIVE.whole[0]);
    const got = await Promise.all(ENTRIES.map(([, enter]) => enter(name)));
    expect(got).toEqual(ENTRIES.map(() => 'Rogue Ronin'));
  });

  it('"Rogue Ronin" is a valid name: within the length limit, kept as typed, never blocked or masked', async () => {
    expect(MASK).toBe('Rogue Ronin');
    expect(MASK.length).toBeLessThanOrEqual(NAME_MAX);
    expect(cleanName(MASK, '')).toBe(MASK);
    expect(isBlockedName(MASK)).toBe(false);
    for (const [where, serve] of SURFACES) expect(serve(MASK), where).toBe(MASK);
    for (const [where, enter] of ENTRIES) expect(await enter(MASK), where).toBe(MASK);
  });
});

describe('everyday names are never blocked', () => {
  it(`${COMMON.length} names and words, and ${FULL.length} full names, pass at every surface and entry point`, async () => {
    expect(FIRST.length + SURNAMES.length).toBeGreaterThanOrEqual(300);
    expect(INNOCENT.length).toBeGreaterThanOrEqual(40);
    const wrong: string[] = [];
    for (const n of [...COMMON, ...FULL]) {
      if (isBlockedName(n)) { wrong.push(n); continue; }
      for (const [where, serve] of SURFACES) if (serve(n) !== n) wrong.push(`${n}: ${where}`);
      for (const [where, enter] of ENTRIES) if ((await enter(n)) !== cleanName(n, '')) wrong.push(`${n}: ${where}`);
    }
    expect(wrong).toEqual([]);
  }, 60000);

  it('every server-made Ronin name (all 65,536 codes) passes', () => {
    const wrong: string[] = [];
    for (let i = 0; i < 0x10000; i++) {
      const n = `Ronin ${i.toString(16).toUpperCase().padStart(4, '0')}`;
      if (isListedName(n)) wrong.push(n);
    }
    expect(wrong).toEqual([]);
  });

  it('an empty name keeps its own fallback, not the mask', async () => {
    expect(shownName('')).toBe('Ronin');
    expect(EMPTY_NAME).toBe('Ronin');
    expect(boardTop([{ player: 'p', name: '', bots: 1, frames: 60 }], undefined)[0].name).toBe('Ronin');
    expect(maskName('')).toBe('');
    expect(entryName('', 'Kami')).toBe('Kami');
    expect(entryName('<>', '')).toBe('');
    expect(entryName('', 'Player 3')).toBe('Player 3');
    expect(entryName('', 'Ronin ABCD')).toBe('Ronin ABCD');
    const [lobby, join, , rankedJoin, endless] = await Promise.all(ENTRIES.map(([, enter]) => enter('')));
    expect(lobby).toBe('Kami');
    expect(join).toBe('Player 2');
    expect(rankedJoin).toMatch(/^Ronin [0-9A-F]{4}$/);
    expect(endless).toBe('Ronin ABCD');
  });
});

describe('the hidden name (by hash) still works', () => {
  // A stand-in: tests never hold the real hidden name, only a hash.
  const STAND_IN = 'Hidden Ninja';
  const HIDDEN = [createHash('sha256').update('hidden ninja', 'utf8').digest('hex')];

  it('the real hash list is unchanged and a hashed name is blocked through the new path', () => {
    expect(isBlockedName(STAND_IN)).toBe(false);
    expect(isBlockedName(STAND_IN, HIDDEN)).toBe(true);
    expect(isBlockedName('  hIdDeN NINJA ', HIDDEN)).toBe(true);
    expect(maskName(STAND_IN, HIDDEN)).toBe(MASK);
    expect(shownName(STAND_IN, HIDDEN)).toBe(MASK);
    expect(maskNames([STAND_IN, 'Bo'], HIDDEN)).toEqual([MASK, 'Bo']);
    expect(maskRank({ name: STAND_IN, division: 'Washi', points: 1, placed: true }, HIDDEN).name).toBe(MASK);
    expect(servedReplays([replayRow(STAND_IN)], HIDDEN)[0].names).toEqual([MASK, 'Bo']);
    expect(servedReplay(replayOne(STAND_IN), HIDDEN).names).toEqual(['Bo', MASK]);
    expect(boardTop([{ player: 'p', name: STAND_IN, bots: 1, frames: 60 }], undefined, HIDDEN)[0].name).toBe(MASK);
  });
});

describe('stored data is never changed', () => {
  const listed = () => cap(ACTIVE.whole[0]) + 's';

  it('boards, replays and players rows saved with a listed name stay as saved after being served masked', async () => {
    const name = listed();
    const store = new MemoryStore();
    await store.savePlayer(fighter('h', name));
    await store.savePlayer(fighter('a', 'Ann'));
    await store.addEndless('b', { guard: 'flick', bots: 4, how: 'K.O.', why: '', tally: { rounds: [] } as never, frames: 900, player: 'h' });
    const before = { board: await store.board('all', 10), player: await store.player('h'), top: await store.rankedTop(10) };
    const served = boardTop(await store.board('all', 10), 'h');
    expect(served[0].name).toBe(MASK);
    expect((await store.rankedTop(10)).map((p) => maskRank({ name: p.name, division: '', points: 0, placed: true }).name)).toContain(MASK);
    expect(JSON.stringify(served)).not.toContain(name);
    expect({ board: await store.board('all', 10), player: await store.player('h'), top: await store.rankedTop(10) }).toEqual(before);
    expect((await store.player('h'))!.name).toBe(name);
  });

  it('a replay saved with a listed name is served masked; the stored match and its inputs are unchanged', async () => {
    const name = listed();
    const store = new MemoryStore();
    await store.addMatch('test', {
      mode: 'quick', cfg: DEFAULT_CFG, standard: true, guard: ['flick', 'pad'], winner: 1, tally: { rounds: [] } as never,
      start: 3, inputs: [[0, 0, 0]] as never, frames: 600, players: ['pa', 'pb'], names: [name, 'Bo'], looks: ['', ''], fight: 'f1',
    } as never);
    const rows = await store.replaysOf('pa', 10);
    expect(rows).toHaveLength(1);
    const raw = (await store.replay(rows[0].n))!;
    const before = JSON.stringify(raw);
    expect(servedReplays(rows)[0].names).toEqual([MASK, 'Bo']);
    const one = servedReplay(raw);
    expect(one).toEqual({ ...raw, names: [MASK, 'Bo'] });
    expect(JSON.stringify(await store.replay(rows[0].n))).toBe(before);
    expect((await store.replaysOf('pa', 10))[0].names).toEqual([name, 'Bo']);
  });
});

describe('the entry points use entryName', () => {
  it('every place a name is set goes through entryName, never cleanName directly', () => {
    const read = (f: string) => readFileSync(new URL(`../server/${f}`, import.meta.url), 'utf8');
    expect(read('lobby.ts')).toMatch(/p\.name = entryName\(m\.name, ''\)/);
    expect(read('tourney.ts')).toMatch(/name: entryName\(name, `Player \$\{this\.players\.length \+ 1\}`\)/);
    expect(read('tourney.ts')).toMatch(/this\.players\[i\]\.name = entryName\(name, this\.players\[i\]\.name\)/);
    expect(read('ranked.ts')).toMatch(/p\.name = entryName\(name, p\.name\)/);
    expect(read('index.ts')).toMatch(/p\.name = entryName\(claim\.name, p\.name\)/);
    for (const f of ['lobby.ts', 'tourney.ts', 'ranked.ts', 'index.ts', 'endless.ts']) expect(read(f)).not.toMatch(/=\s*cleanName\(/);
    expect(NAME_MAX).toBe(14);
  });
});
