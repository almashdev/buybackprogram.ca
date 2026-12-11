import 'server-only';
import { env } from '@/lib/env';
import { checkElevation } from './elevate-token';

/** True when `token` is a valid, unexpired elevation token for this phone key and staff member. False when MOBILE_ELEVATE_SECRET is unset. */
export function verifyElevation(token: string | null, keyId: string, staffId: string): boolean { return checkElevation(token, keyId, staffId, env.mobileElevateSecret); }
