// The name word list, as plain data. This is the only file in the repo that may hold offensive words.
// Written for Papercut by hand (no list was in the repo or in an installed package); matched by
// server/nameFilter.ts. Words are lower-case a-z with no repeats folded: the matcher handles
// capitals, accents, look-alike digits and stretched letters ("fuuuck") itself.
//
// Two ways a word can match:
// - inside: anywhere in the name, even glued to other letters or split by spaces. Only long,
//   unambiguous words that no common name or word contains (or that ALLOWED covers).
// - whole: only as a whole word of the name (split on spaces, _ . ' -, digits and capitals),
//   optionally with one of SUFFIXES. Short or risky words go here (the Scunthorpe problem).

export interface WordTier { inside: readonly string[]; whole: readonly string[] }

/**
 * Three tiers; each includes the ones before it. STRICTNESS picks the tier in use.
 * A: slurs, hate terms and strong profanity. B: A plus milder swearing. C: B plus sexual and violent terms.
 */
export const TIERS: Readonly<Record<'A' | 'B' | 'C', WordTier>> = {
  A: {
    inside: [
      'nigger', 'nigga', 'niggah', 'faggot', 'fuck', 'phuck', 'cocksucker', 'bullshit', 'hitler',
    ],
    whole: [
      // slurs and hate terms
      'chink', 'gook', 'spic', 'wetback', 'kike', 'paki', 'coon', 'raghead', 'towelhead', 'beaner', 'fag',
      'tranny', 'retard', 'darkie', 'nazi', 'kkk',
      // strong profanity
      'fuk', 'fck', 'fuq', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'twat', 'wanker', 'asshole', 'dickhead', 'pussy',
    ],
  },
  B: {
    inside: [],
    whole: [
      'ass', 'arse', 'arsehole', 'bastard', 'bollocks', 'bugger', 'crap', 'damn', 'dick', 'piss', 'prick', 'cock',
      'douche', 'wtf', 'hell', 'stfu',
    ],
  },
  C: {
    inside: ['dildo', 'vagina'],
    whole: [
      'sex', 'porn', 'penis', 'boob', 'tits', 'anal', 'cum', 'rape', 'rapist', 'nude', 'horny', 'kill', 'killer', 'murder',
      'suicide', 'kys',
    ],
  },
};

/** The tier in use. Recommended A (Questions for Marz, 1); changing it is a one-line revision. */
export const STRICTNESS: keyof typeof TIERS = 'A';

/** Endings a whole word may carry and still match ("…s", "…ing", "…head"). */
export const SUFFIXES: readonly string[] = [
  's', 'es', 'er', 'ers', 'ed', 'ing', 'y', 'ie', 'ies', 'z', 'head', 'heads', 'face', 'hole', 'holes', 'bag', 'wad', 'stain', 'lord', 'master',
];

/**
 * Innocent words and real names that a word above (with a suffix, or inside) would catch by mistake.
 * A name word on this list is never matched, and is left out when the name is read with its spaces dropped.
 */
export const ALLOWED: readonly string[] = [
  // A
  'spicy', 'spicer', 'spices', 'spiced', 'spicing', 'snigger', 'sniggers', 'sniggered', 'sniggering', 'niggard', 'niggardly',
  'retarder',
  // B
  'cocky', 'cocker', 'cockers', 'cocked', 'heller', 'helly', 'helles', 'helling', 'dicky', 'dickie',
  // C
  'cumming', 'cummings', 'killy', 'booby',
];
