// Text size and Colour help (Settings): saved, cleaned, applied, and Normal / Off is the game as it was.
// Whether every screen still fits at each size is checked in a real browser: readability-fit.test.ts.

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { DEFAULT_DISPLAY, SETTINGS_KEY, cleanDisplay, loadDisplay, saveDisplay } from '../src/settings';
import { TEXT_SCALE, TEXT_SIZES, applyColourHelp, applyTextSize, colourHelp, loadColourHelp, setColourHelp } from '../src/readability';
import { store } from '../src/store';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const cloud = createRequire(import.meta.url)('../desktop/cloud.cjs') as { CLOUD_KEYS: string[] };

/** Just enough of a page element, and of localStorage, to run without a browser. */
function fakeRoot() {
  const vars = new Map<string, string>(), classes = new Set<string>();
  return { vars, classes, style: { setProperty: (k: string, v: string) => { vars.set(k, v); }, removeProperty: (k: string) => vars.delete(k) }, classList: { toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)) } };
}
function fakeStorage() {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } };
}

describe('text size', () => {
  it('is saved with the display settings and read back; anything unknown is Normal', () => {
    fakeStorage();
    expect(loadDisplay().text).toBe('normal');
    saveDisplay({ ...DEFAULT_DISPLAY, text: 'larger' });
    expect(loadDisplay().text).toBe('larger');
    store.set(SETTINGS_KEY, JSON.stringify({ scale: 0.75, text: 'huge' })); // hand-edited
    expect(loadDisplay()).toEqual({ ...DEFAULT_DISPLAY, scale: 0.75 });
    expect(cleanDisplay({ scale: 0.75 }).text).toBe('normal'); // a file from before this setting
  });

  it('Normal sets nothing on the page; Large and Larger set the scale', () => {
    const r = fakeRoot();
    for (const size of TEXT_SIZES) {
      applyTextSize(size, r);
      expect(r.vars.get('--text-scale')).toBe(size === 'normal' ? undefined : String(TEXT_SCALE[size]));
      expect(r.classes.has('big-text')).toBe(size !== 'normal');
    }
    applyTextSize('normal', r);
    expect(r.vars.size + r.classes.size).toBe(0);
    expect(TEXT_SCALE.normal).toBe(1);
    expect(css).toMatch(/:root \{\s*--text-scale: 1;/);
  });

  it('every font size in the stylesheet follows the setting (only the big banner and the logo have their own)', () => {
    const own = ['font: 800 clamp(40px, 8vw, 86px)/.95 var(--display)', 'font-size: clamp(28px, min(5vw, 6.6vh), 72px)' /* the same banner, for results */, 'font-size: clamp(52px, 9vw, 76px)'];
    const fixed = [...css.matchAll(/font(?:-size)?:[^;}]*/g)].map((m) => m[0].trim())
      .filter((f) => /\dpx/.test(f.replace(/calc\([\d.]+px \* var\(--text-scale\)\)/g, '')) && !own.includes(f));
    // The title logo is a picture, so its two leftover font sizes don't show.
    expect(fixed).toEqual([]);
  });
});

describe('Colour help', () => {
  it('is off until picked, remembered, and marks the page', () => {
    fakeStorage();
    expect(loadColourHelp()).toBe(false);
    const r = fakeRoot();
    (globalThis as { document?: unknown }).document = { documentElement: r };
    setColourHelp(true);
    expect(loadColourHelp()).toBe(true);
    expect(colourHelp.on).toBe(true);
    expect(r.classes.has('colour-help')).toBe(true);
    applyColourHelp(false);
    expect(r.classes.size).toBe(0);
    expect(loadColourHelp()).toBe(true); // applying alone doesn't change what's saved
    delete (globalThis as { document?: unknown }).document;
  });

  it('follows the player to another PC through Steam Cloud; text size stays with the PC', () => {
    expect(cloud.CLOUD_KEYS).toContain('papercut.colourHelp');
    expect(cloud.CLOUD_KEYS).not.toContain(SETTINGS_KEY);
  });

  it('changes nothing in the stylesheet unless it is on', () => {
    const rules = [...css.matchAll(/([^{}]*colour-help[^{}]*)\{/g)].flatMap((m) => m[1].split(',').map((x) => x.trim()));
    expect(rules.length).toBeGreaterThan(3);
    for (const sel of rules) expect(sel.startsWith('.colour-help ')).toBe(true);
  });
});
