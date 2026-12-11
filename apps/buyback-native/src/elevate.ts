// Money out from the phone (server: src/features/mobile/modules/elevate-routes.ts). A phone key never moves money alone: the
// person passes Face ID or a fingerprint, then types the current code of their authenticator, and the server answers a token
// for five minutes. The token lives in memory only (never stored), and goes in the x-buyback-elevate header of money requests.
// Pure TypeScript with the api passed in, so it runs under node --test; the screen part is useMoney.tsx.
import type { Answer } from './api';

export const ELEVATE_HEADER = 'x-buyback-elevate';
/** The server says 300 seconds; the app lets go of the token 15 seconds early so a request never starts with an expired one. */
const EARLY_MS = 15_000;
export interface PostApi { post<T>(auth: 'staff', path: string, body?: unknown, headers?: Record<string, string>): Promise<Answer<T>> }

export function createElevation(now: () => number = Date.now) {
  let held: { value: string; until: number } | null = null;
  const token = () => (held && held.until > now() ? held.value : null);
  return {
    token,
    live: () => token() !== null,
    clear: () => { held = null; },
    /** Trade a typed authenticator code for a token. The phone must already have passed Face ID. */
    async exchange(api: PostApi, code: string): Promise<Answer<null>> {
      const c = code.replace(/\s/g, '');
      if (!/^\d{6}$/.test(c)) return { ok: false, code: 'bad_request', error: 'Type the 6-digit code from your authenticator app.' };
      const r = await api.post<{ token: string; expires_in: number }>('staff', '/staff/elevate', { code: c });
      if (!r.ok) return r;
      held = { value: r.data.token, until: now() + r.data.expires_in * 1000 - EARLY_MS };
      return { ok: true, data: null };
    },
    /** Run a money request with the token. `need` is true when there is no live token or the server no longer accepts it: ask again. */
    async send<T>(api: PostApi, path: string, body: unknown): Promise<{ need: true } | { need: false; answer: Answer<T> }> {
      const t = token();
      if (!t) return { need: true };
      const answer = await api.post<T>('staff', path, body, { [ELEVATE_HEADER]: t });
      if (!answer.ok && answer.code === 'auth') { held = null; return { need: true }; }
      return { need: false, answer };
    }
  };
}
export type Elevation = ReturnType<typeof createElevation>;
/** The one token holder of the app. */
export const elevation = createElevation();
