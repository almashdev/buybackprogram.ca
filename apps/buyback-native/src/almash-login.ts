// "Continue with your Almash account" (REQ-114): the sign-in runs in the phone's own browser and comes back by the app link
// /app/account-callback (PKCE, no web view). The rules of the link are the kit's (@almash/kit/native-app/signin). This file keeps
// the verifier between the two steps and tells the sign-in screen how it ended. The phone's parts are passed in, so it runs
// under node --test; src/almash.ts joins it to the Keychain, the browser and the server.
import { b64u, readReturn, startUrl, verifierFrom, verifierFresh } from '@almash/kit/native-app/signin';

/** Why nobody was signed in, in the website's words (kit customerSignInNotice; the unit test keeps the two the same). */
export const ALMASH_WORDS: Record<string, string> = {
  no_account: 'There is no account here for that email address yet.',
  closed: 'The account for that email address is closed. Contact us to open it again.',
  switched_off: 'The Almash login is switched off here right now. Sign in below.',
  cancelled: 'You did not share your email address, so nothing changed. Sign in below, or try again.',
  expired: 'That sign-in took too long or was started in another browser. Try again.',
  unavailable: 'The Almash login does not answer right now. Sign in below, or try again in a few minutes.'
};
export const almashWords = (reason: string): string => (Object.hasOwn(ALMASH_WORDS, reason) ? ALMASH_WORDS[reason]! : ALMASH_WORDS.expired!);

export type Ended = { ok: true } | { ok: false; message: string };
export type Phone = {
  site: string; now: () => number; random: () => Uint8Array;
  /** SHA-256 as base64 */ digest: (text: string) => Promise<string>;
  read: () => Promise<string | null>; write: (v: string | null) => Promise<void>;
  browse: (url: string) => Promise<unknown>;
  exchange: (code: string, verifier: string) => Promise<{ ok: true; data: { token: string } } | { ok: false; error: string }>;
  signedIn: (token: string) => Promise<void>;
};
export function almashLogin(p: Phone) {
  const listeners = new Set<(r: Ended) => void>(); let unheard: Ended | null = null; // an answer that came before the screen was open
  const tell = (r: Ended) => { if (listeners.size) listeners.forEach((f) => f(r)); else unheard = r.ok ? null : r; };
  return {
    /** Step 1: a fresh verifier in the Keychain, then the browser. */
    async start(): Promise<void> {
      const verifier = verifierFrom(p.random()), challenge = b64u(await p.digest(verifier));
      await p.write(JSON.stringify({ verifier, at: p.now() }));
      await p.browse(startUrl(p.site, challenge, '/account/almash/start'));
    },
    /** Step 2: the browser came back. The verifier works once and is dropped whatever the answer is. */
    async finish(url: string): Promise<void> {
      const r = readReturn(url, p.site, '/app/account-callback'); if (!r) return;
      const kept = await p.read(); await p.write(null);
      if ('error' in r) return tell({ ok: false, message: almashWords(r.error) });
      let v: { verifier?: string; at?: number } = {};
      try { v = JSON.parse(kept ?? '{}') as typeof v; } catch { v = {}; }
      if (!v.verifier || typeof v.at !== 'number' || !verifierFresh(v.at, p.now())) return tell({ ok: false, message: almashWords('expired') });
      const a = await p.exchange(r.code, v.verifier);
      if (!a.ok) return tell({ ok: false, message: a.error });
      await p.signedIn(a.data.token); tell({ ok: true });
    },
    /** The sign-in screen hears how it ended, also when that was just before it opened. */
    on(f: (r: Ended) => void): () => void { listeners.add(f); if (unheard) { f(unheard); unheard = null; } return () => { listeners.delete(f); }; }
  };
}
