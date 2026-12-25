// A page asked for from outside the app: a tapped alert, a widget, the Lock Screen card, a link in an email, the icon's menu. It can
// arrive while the app is starting, while it is locked, or a moment before Face ID covers it. It then waits, and opens after the unlock.
// Pure, tested with npm test.
export const JUST_MS = 5_000;
export function createOpener(now: () => number = Date.now) {
  let open: ((path: string) => void) | null = null, waiting: string | null = null, last: { path: string; at: number } | null = null;
  const go = (path: string) => { last = { path, at: now() }; open!(path); };
  return {
    /** Open this page now, or as soon as the app can. The newest one wins. */
    take(path: string) { if (open) go(path); else waiting = path; },
    /** The app can open pages from here on. Returns the function that says it no longer can. */
    attach(to: (path: string) => void): () => void { open = to; const w = waiting; waiting = null; if (w) go(w); return () => { if (open === to) open = null; }; },
    /** The app is about to lock: the page that was opened a moment ago is opened again after the unlock, and so is one asked for until then. */
    locking() { if (last && now() - last.at < JUST_MS) waiting = last.path; last = null; open = null; }
  };
}

type Front = { currentState?: string | null; addEventListener(e: 'change', l: () => void): { remove(): void } };
/** Runs `fn` once, when the app is in front. An alert can start the app behind the Lock Screen (it renews the widget): Face ID and the
 *  sign-in on the phone wait for the front, or the app opens locked. Returns the stop function. */
export function whenInFront(app: Front, fn: () => void): () => void {
  let done = false;
  const go = () => { if (done || app.currentState !== 'active') return; done = true; s.remove(); fn(); };
  const s = app.addEventListener('change', go);
  // the change can fall between the first look and the listener, so the state is read after the listener is there
  go();
  return () => { done = true; s.remove(); };
}
