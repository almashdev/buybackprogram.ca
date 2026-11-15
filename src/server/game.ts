import 'server-only';
import { refusalMessage } from '@almash/kit/db';
import { allowed, clientKey } from './forms';
import { rpc } from './db';

export interface GameCfg { on: boolean; pages: number; seconds: number; exit: boolean; per_visit: number; reshow_days: number }
export const gameCfg = (): Promise<GameCfg> => rpc<GameCfg>('game_cfg').catch(() => ({ on: false, pages: 2, seconds: 25, exit: false, per_visit: 1, reshow_days: 14 }));

/** Start a play (the database draws the prize) or claim it with an email address. */
export async function gameCall(b: Record<string, unknown>): Promise<Record<string, unknown>> {
  const who = await clientKey();
  if (!(await allowed('game', who.key, 30, '1 hour'))) return { ok: false, message: 'Too many tries from this connection. Try again later.' };
  const str = (k: string, n: number) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, n) : null);
  try {
    if (b.action === 'start') return await rpc('game_start', { p: { visitor: str('visitor', 64), kind: str('kind', 20), ip_key: who.key } });
    if (b.action === 'claim') return await rpc('game_claim', { p: { token: str('token', 64), email: str('email', 254), first_name: str('first_name', 80), marketing: b.marketing === true, path: str('path', 300) } });
    return { ok: false, message: 'That is not available.' };
  } catch (e) { return { ok: false, message: refusalMessage(e) }; }
}
