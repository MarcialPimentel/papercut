// The name word filter: does a player name match the word list (server/nameWords.ts) or a hidden
// name's hash (server/hiddenNames.ts)? Matching logic only; what happens to a blocked name is decided
// where names are served (masked) and where they are set (replaced), both in hiddenNames.ts.
//
// How a name is read:
// 1. Accents are dropped (é -> e), wide letters folded, and Cyrillic and Greek letters that look like
//    Latin ones are read as those (Cyrillic а as a).
// 2. The name is cut into words at spaces, _ . ' -, at the digits 2 6 9 and at a capital after a small
//    letter ("BigName" -> big, name). The digits 0 1 3 4 5 7 8 stand in for o i/l e a s t b.
// 3. A "whole" list word matches a run of neighbouring words joined up ("s h i t", "Sh It") that is
//    exactly the list word, stretched letters allowed ("shiiit"), plus at most one ending from SUFFIXES.
//    Digits at the edges of the run are ignored ("Word99").
// 4. An "inside" list word matches anywhere in the whole name read with its separators dropped.
// 5. A word on the ALLOWED list is never matched and is left out of step 4.

import { HIDDEN_NAME_HASHES, nameHash } from './hiddenNames';
import { ALLOWED, STRICTNESS, SUFFIXES, TIERS, type WordTier } from './nameWords';

/** Look-alike letters from other scripts, read as the Latin letter they look like. */
const LOOKALIKE: Record<string, string> = {
  // Cyrillic
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l',
  А: 'a', В: 'b', Е: 'e', К: 'k', М: 'm', Н: 'h', О: 'o', Р: 'p', С: 'c', Т: 't', Х: 'x', У: 'y', І: 'i', Ј: 'j', Ѕ: 's',
  // Greek
  α: 'a', ο: 'o', ι: 'i', κ: 'k', ν: 'v', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
  Α: 'a', Β: 'b', Ε: 'e', Ζ: 'z', Η: 'h', Ι: 'i', Κ: 'k', Μ: 'm', Ν: 'n', Ο: 'o', Ρ: 'p', Τ: 't', Υ: 'y', Χ: 'x',
  // other
  ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ı: 'i',
};

/** Digits that stand in for a letter, and the letter. Other digits cut a name into words. */
const DIGIT_FOR: Record<string, string> = { a: '4', b: '8', e: '3', i: '1', l: '1', o: '0', s: '5', t: '7' };
const SPLIT_DIGITS = /[269]/;

/** A name with accents dropped, wide forms folded and look-alike letters read as Latin; case kept. */
function fold(name: string): string {
  return [...name.normalize('NFKD').replace(/\p{M}/gu, '')].map((c) => LOOKALIKE[c] ?? c).join('');
}

/** The name's words, small letters: cut at separators, the split digits, and capitals after small letters. */
export function nameWordsOf(name: string): string[] {
  return fold(name)
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .toLowerCase()
    .split(new RegExp(`[\\s_.'\\-]+|${SPLIT_DIGITS.source}+`, 'u'))
    .filter(Boolean);
}

/** A regex body for a word: each letter may be its look-alike digit; a run of n letters matches n or more. */
function pattern(word: string): string {
  let out = '';
  for (let i = 0; i < word.length;) {
    let n = 1;
    while (word[i + n] === word[i]) n++;
    const c = word[i], d = DIGIT_FOR[c];
    out += `${d ? `[${c}${d}]` : c}{${n},}`;
    i += n;
  }
  return out;
}

const alt = (words: readonly string[]) => words.map(pattern).join('|');

/** The words of one tier and every tier before it. */
export function tierWords(tier: keyof typeof TIERS): WordTier {
  const keys = (['A', 'B', 'C'] as const).slice(0, ['A', 'B', 'C'].indexOf(tier) + 1);
  return { inside: keys.flatMap((k) => TIERS[k].inside), whole: keys.flatMap((k) => TIERS[k].whole) };
}

interface Matcher { whole: RegExp; inside: RegExp | null }

function matcher(words: WordTier): Matcher {
  return {
    whole: new RegExp(`^(?:${alt([...words.whole, ...words.inside])})(?:${alt(SUFFIXES)})?$`, 'u'),
    inside: words.inside.length ? new RegExp(alt(words.inside), 'u') : null,
  };
}

const ALLOWED_RE = new RegExp(`^(?:${alt(ALLOWED)})$`, 'u');
const ACTIVE = matcher(tierWords(STRICTNESS));
const BY_TIER = new Map<string, Matcher>();

/** Does the name match the word list? (Not the hashes: see isBlockedName.) `tier` is for tests and the PR's counts. */
export function isListedName(name: string, tier?: keyof typeof TIERS): boolean {
  let m = ACTIVE;
  if (tier) {
    if (!BY_TIER.has(tier)) BY_TIER.set(tier, matcher(tierWords(tier)));
    m = BY_TIER.get(tier)!;
  }
  const words = nameWordsOf(name);
  // Whole words, and runs of neighbouring words joined up ("s h i t").
  for (let i = 0; i < words.length; i++) {
    let run = '';
    for (let j = i; j < words.length; j++) {
      run += words[j];
      for (const r of new Set([run, run.replace(/^\d+|\d+$/g, '')])) {
        if (r && !ALLOWED_RE.test(r) && m.whole.test(r)) return true;
      }
    }
  }
  // Long words anywhere, with the separators dropped and allowed words left out.
  return !!m.inside && m.inside.test(words.filter((w) => !ALLOWED_RE.test(w)).join(''));
}

/** Is this name blocked: one of the hidden names (by hash), or a match for the word list? */
export function isBlockedName(name: string, hidden: readonly string[] = HIDDEN_NAME_HASHES): boolean {
  return !!name && (hidden.includes(nameHash(name)) || isListedName(name));
}
