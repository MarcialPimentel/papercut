// The two readability settings (Settings screen): how big the text is, and Colour help, which adds a shape or a
// pattern wherever a colour alone tells you something. Both only change what is drawn, never the fight.
// Text size is saved with the display settings (src/settings.ts: each PC keeps its own, a Deck wants bigger text
// than a monitor); Colour help has its own key, because it belongs to the player and follows them (Steam Cloud).

import { store } from './store';

export type TextSize = 'normal' | 'large' | 'larger';
export const TEXT_SIZES: readonly TextSize[] = ['normal', 'large', 'larger'];
/** What every font size in style.css is multiplied by (the CSS variable --text-scale). Normal is the game as it was. */
export const TEXT_SCALE: Readonly<Record<TextSize, number>> = { normal: 1, large: 1.25, larger: 1.5 };

type Root = { style: { setProperty(k: string, v: string): void; removeProperty(k: string): unknown }; classList: { toggle(c: string, on: boolean): unknown } };

/** Put a text size on the page. Normal sets nothing at all, so the page is exactly the one without the setting. */
export function applyTextSize(size: TextSize, root: Root = document.documentElement) {
  if (size === 'normal') root.style.removeProperty('--text-scale'); else root.style.setProperty('--text-scale', String(TEXT_SCALE[size]));
  root.classList.toggle('big-text', size !== 'normal');
}

const KEY = 'papercut.colourHelp';
/** Is Colour help on? Read by the drawing code (cuts, slash lines, the hitbox view). */
export const colourHelp = { on: false };
export const loadColourHelp = () => store.get(KEY) === 'on';
export function applyColourHelp(on: boolean, root: Root = document.documentElement) {
  colourHelp.on = on;
  root.classList.toggle('colour-help', on);
}
export function setColourHelp(on: boolean) { store.set(KEY, on ? 'on' : 'off'); applyColourHelp(on); }
