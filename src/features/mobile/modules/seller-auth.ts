import 'server-only';
import type { Ctx } from '../registry';

/** The signed-in seller for an app request ("Authorization: Bearer bbs_..."), or null. The seller slice fills this in. */
export async function sellerFromRequest(_req: Request): Promise<Ctx['seller']> { return null; }
