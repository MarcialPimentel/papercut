/** Every page this browser opens refuses to lock the mouse: on Windows even a hidden browser takes the PC's real one.
 *  The game refuses too (Controls.lock); this also covers older builds. Every script that starts a browser uses it
 *  (tests/mouse-lock.test.ts checks). */
export function noMouseLock(browser) {
  const block = async (made) => { await made.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.resolve(); }); return made; };
  for (const make of ['newContext', 'newPage']) { const real = browser[make].bind(browser); browser[make] = async (o) => block(await real(o)); }
  return browser;
}
