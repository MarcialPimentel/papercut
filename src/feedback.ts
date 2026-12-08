// The Feedback note (studio standard 3): a paper note players can send from any screen, the menus and the
// fight alike. The game attaches where they are (screen, mode, build, device...) so they only write what
// happened. Saved on the server (POST /api/feedback) and read by Marz on the private /players page.

export const NOTE_MAX = 1500;

export interface FeedbackSetup {
  site: string;
  install: () => string;
  /** Where the player is right now: sent with the note. */
  context: () => Record<string, unknown>;
  /** The note opened or closed (the game frees or takes back the mouse and keys). */
  onToggle: (open: boolean) => void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function setupFeedback(o: FeedbackSetup) {
  const box = $('note'), form = $<HTMLFormElement>('noteForm'), text = $<HTMLTextAreaElement>('noteText');
  const msg = $('noteMsg'), count = $('noteCount'), send = $<HTMLButtonElement>('noteSend');
  let sending = false, closeTimer = 0, back: HTMLElement | null = null;

  const showCount = () => { count.textContent = `${text.value.length} / ${NOTE_MAX}`; };
  function open() {
    if (!box.hidden) return;
    clearTimeout(closeTimer);
    back = document.activeElement as HTMLElement | null;
    box.hidden = false; msg.textContent = ''; msg.className = 'note-msg'; showCount();
    o.onToggle(true);
    requestAnimationFrame(() => text.focus());
  }
  function close() {
    if (box.hidden) return;
    box.hidden = true;
    o.onToggle(false);
    back?.focus?.();
  }

  for (const b of document.querySelectorAll<HTMLElement>('[data-feedback]')) b.addEventListener('click', open);
  $('noteClose').addEventListener('click', close);
  box.addEventListener('click', (e) => { if (e.target === box) close(); }); // a click outside the note
  text.addEventListener('input', showCount);
  // Esc closes the note before anything else sees it (in a fight Esc would otherwise leave).
  addEventListener('keydown', (e) => { if (!box.hidden && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = text.value.trim();
    if (message.length < 3) { msg.textContent = 'Write a few words first.'; msg.className = 'note-msg bad'; return; }
    if (sending) return;
    sending = true; send.disabled = true; msg.textContent = 'Sending…'; msg.className = 'note-msg';
    const kind = (form.querySelector<HTMLInputElement>('input[name="kind"]:checked')?.value) ?? 'other';
    try {
      const r = await fetch(`${o.site}/api/feedback`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ install: o.install(), kind, message, context: o.context() }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Could not send it. Try again in a moment.');
      text.value = ''; showCount();
      msg.textContent = 'Thanks! Marz reads every note.'; msg.className = 'note-msg ok';
      closeTimer = window.setTimeout(close, 1800);
    } catch (err) {
      msg.textContent = err instanceof TypeError ? 'No connection. Check your internet and try again.' : (err as Error).message;
      msg.className = 'note-msg bad';
    } finally { sending = false; send.disabled = false; }
  });

  return { open, close, get isOpen() { return !box.hidden; } };
}
