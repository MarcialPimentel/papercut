// Every word of the story. {rival} is the partner who left (Kami or Sumi); {you} is the one you play.
import type { Hero, RivalId } from './story';

export const HERO_NAMES: Record<Hero, string> = { kami: 'Kami', sumi: 'Sumi' };
export const rivalName = (r: RivalId, hero: Hero) => (r === 'nori' ? 'Nori' : r === 'hasami' ? 'Hasami' : HERO_NAMES[hero === 'kami' ? 'sumi' : 'kami']);

/** The handwriting on a fight's page. `tip` is the rival's habit, in plain words. */
export interface PageText { title: string; place: string; before: string[]; tip: string; after: string[]; lost: string; reward: string }

export const INTRO = 'You and {rival} filled this notebook together, a duel to a page. Only the last page is blank. This morning {rival} was gone, and so was the ink.';
export const PAGES_TEXT: readonly PageText[] = [
  {
    title: 'Nori', place: 'Graph paper',
    before: ['"{rival} asked me to hold you here. I am glue. Holding is what I do."'],
    tip: 'Nori picks a guard and sticks to it. Cut where Nori isn\'t guarding.',
    after: ['"All right, you\'ve come unstuck. {rival} went on ahead. Mind the scissors."'],
    lost: '"Stay a while. Everyone does."',
    reward: 'Nori\'s glue cap and Paste print',
  },
  {
    title: 'Hasami', place: 'Graph paper',
    before: ['"Nori holds on. I let go. One big snip and you\'re confetti."'],
    tip: 'Hasami swings slow heavies. A light slash into the wind-up is a counter cut.',
    after: ['"Cut, by a sheet of paper. Fine. {rival} is on the last page, writing the ending without you."'],
    lost: '"Snip. Next."',
    reward: 'Hasami\'s scissor crest and Cut lines print',
  },
  {
    title: 'The last page', place: 'Back cover',
    before: ['"We filled every page together. Let me finish this one alone."', 'Nori and Hasami have taped themselves back together to stand in your way.'],
    tip: 'Three rivals, one strip, no healing. Lose and this page starts again.',
    after: ['"I couldn\'t think of an ending," says {rival}. "That was a good one."', 'You both sign the page.'],
    lost: '"Go back, {you}. It\'s only one page."',
    reward: '{rival}\'s folded helmet and Last page print',
  },
];

export const tell = (t: string, hero: Hero) => t.replace(/\{rival\}/g, rivalName('partner', hero)).replace(/\{you\}/g, HERO_NAMES[hero]);
