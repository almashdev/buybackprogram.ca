import 'server-only';
import { after } from 'next/server';
import { crossSiteWriteRefused } from '@almash/kit/security';
import type { SignMail } from '@almash/kit/sign-docs';
import { createSignDocs } from '@almash/kit/sign-docs/server';
import type { AppFunction } from '@/lib/db/types';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/request-safety';
import { door, rpc } from './db';
import { store } from './files';
import { getStaff, type Staff } from './staff';
import { isRefusal } from './uploads';

/** An address that bounced gets nothing, and staff are told so at once: the answer is false. */
async function mail(m: SignMail & { url: string }): Promise<boolean> {
  const { name = '', number, title, due_on, note } = m.vars;
  const vars = { first_name: name.split(' ')[0], document_number: number, document_title: title, sign_by: due_on, withdrawn_why: note, sign_url: m.url };
  try { return await rpc<boolean>('sign_tell', { p_code: m.code, p_to: m.to, p_vars: vars, p_dedupe: m.dedupe }); }
  catch (e) { console.error(`email ${m.code} was not queued: ${e instanceof Error ? e.name : 'error'}`); return false; }
}

// Documents to sign (kit sign-docs, REQ-112). The database decides who sees what; the kit moves the PDFs, makes the signed
// copy and answers the requests.
export const signDocs = createSignDocs<Pick<Staff, 'id' | 'aal'>>({
  door: (staff, kind, name, p) => door({ id: staff.id, aal: staff.aal }, kind, name, p),
  rpc: (fn, args) => rpc(fn as AppFunction, args),
  store,
  mail,
  isRefusal,
  origin: () => env.appUrl,
  // the proxy refuses a write from another website first; this one stays for a route that is ever left out of it
  crossSite: (req) => { const u = new URL(req.url); return crossSiteWriteRefused(req.method, `${u.protocol}//${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? u.host}${u.pathname}`, req.headers.get('origin'), req.headers.get('sec-fetch-site'), []); },
  clientIp: (h) => clientIp((n) => h.get(n), env.appEnv === 'production'),
  salt: env.visitorSalt,
  timeZone: 'America/Toronto',
  base: '/staff/documents',
  later: (work) => after(work)
});
/** The person who asks; a suspended one is out. */
export const signStaff = async (): Promise<Staff | null> => { const s = await getStaff(); return s && !s.suspended ? s : null; };
