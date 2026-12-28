// A scripted browser must never lock the mouse: on Windows even a hidden one takes the PC's real mouse.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Controls } from '../src/input';
import { noMouseLock } from '../tools/no-mouse-lock.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
afterEach(() => vi.unstubAllGlobals());

describe('the mouse lock', () => {
  const asks = (webdriver: boolean) => {
    vi.stubGlobal('navigator', { webdriver });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const requestPointerLock = vi.fn(() => Promise.resolve());
    Controls.prototype.lock.call({ locked: false, lockWanted: true, device: 'mouse', canvas: { requestPointerLock } } as unknown as Controls);
    return requestPointerLock.mock.calls.length;
  };
  it('holds a real player\'s mouse', () => expect(asks(false)).toBe(1));
  it('never asks when a script drives the browser', () => expect(asks(true)).toBe(0));

  it('the helper blocks it in every new window and page', async () => {
    const made = () => ({ addInitScript: vi.fn(async () => {}) });
    const browser = noMouseLock({ newContext: async () => made(), newPage: async () => made() });
    for (const m of [await browser.newContext(), await browser.newPage()]) expect(m.addInitScript).toHaveBeenCalledOnce();
  });

  it('every script that starts a browser uses the helper', () => {
    const starts = /\b(chromium|firefox|webkit)\s*\.\s*(launch|connect)\w*\(/;
    const files = ['tests', 'tools'].flatMap((d) => readdirSync(join(ROOT, d), { recursive: true, encoding: 'utf8' }).map((f) => join(ROOT, d, f)))
      .filter((f) => /\.(ts|js|mjs|cjs)$/.test(f) && !/[\\/](node_modules|cache)[\\/]/.test(f));
    const starters = files.filter((f) => starts.test(readFileSync(f, 'utf8')));
    expect(starters.length).toBeGreaterThan(2);
    expect(starters.filter((f) => !/noMouseLock\(await /.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
