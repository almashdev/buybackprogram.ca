// Who the app opens for, and when it locks. Pure, so both rules run under node --test.
import type { Answer } from './api';

export type Who = { roles: string[]; sellerName: string | null; staffName: string | null };
/** Merge the two sign-ins on this phone. With no signal the last confirmed roles stand, so nobody looks signed out in a lift; a refused key or session drops its roles at once. */
export function mergeWho(seller: Answer<{ name: string | null }> | null, staff: Answer<{ name: string | null; roles: string[] }> | null, investor: boolean, last: string | null): Who {
  let old: Partial<Who> = {}; try { old = last ? (JSON.parse(last) as Partial<Who>) : {}; } catch { /* nothing kept */ }
  const before = Array.isArray(old.roles) ? old.roles : [];
  const roles: string[] = []; let sellerName: string | null = null, staffName: string | null = null;
  if (seller?.ok) { roles.push('seller'); sellerName = seller.data.name; } else if (seller && seller.code !== 'auth') { roles.push('seller'); sellerName = old.sellerName ?? null; }
  if (staff?.ok) { roles.push(...staff.data.roles); staffName = staff.data.name; } else if (staff && staff.code !== 'auth') { roles.push(...before.filter((r) => r !== 'seller' && r !== 'investor')); staffName = old.staffName ?? null; }
  if (investor) roles.push('investor');
  return { roles: [...new Set(roles)], sellerName, staffName };
}
/** Away this long, the app asks for Face ID again. Short enough to protect, long enough that switching to a mail app does not. */
export const LOCK_AFTER_MS = 60_000;
/** Lock on return only after the app was really in the background: the Face ID sheet itself makes the app inactive for a moment and must not lock it again. */
export const shouldLock = (awaySince: number | null, now: number) => awaySince !== null && now - awaySince >= LOCK_AFTER_MS;
