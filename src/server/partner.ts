import 'server-only';
import { after } from 'next/server';
import { refusalMessage } from '@almash/kit/db';
import { CONSENT_TEXT } from '@almash/kit/esign';
import { clockTime, longDate } from '@/lib/dates';
import { textPdf } from '@/lib/pdf';
import { rpc } from './db';
import { allowed, clientKey } from './forms';
import { runMail } from './mail';

const TOKEN = /^[0-9a-f]{32,80}$/;
/** A partner signs the terms or ends the partnership, on the site and in the app. The database finds them by their private link and holds every rule. */
export async function partnerDo(token: string, action: string, v: { name?: string; title?: string; agree?: boolean; sha256?: string }): Promise<{ ok: boolean; message: string }> {
  if (!TOKEN.test(token) || (action !== 'sign' && action !== 'end')) return { ok: false, message: 'That page was not found.' };
  const who = await clientKey();
  if (!(await allowed('partner', who.key, 20, '1 hour'))) return { ok: false, message: 'Too many tries from this connection. Wait a little, then try again.' };
  try { await rpc('partner_act', { p_token: token, p_action: action, p: action === 'end' ? {} : { name: v.name, title: v.title, agree: v.agree === true, sha256: v.sha256, consent: CONSENT_TEXT, ip_key: who.key, ua: who.ua } }); }
  catch (e) { return { ok: false, message: refusalMessage(e) }; }
  after(() => runMail().catch(() => undefined));
  return { ok: true, message: action === 'sign' ? 'Signed. Thank you.' : 'The partnership ends. We sent you the last day by email.' };
}

/** The signed terms with who signed, when and how. The same words every time: it is made from what was signed. */
export async function partnerTermsPdf(token: string, version: number | null): Promise<Response> {
  const a = TOKEN.test(token) ? await rpc<{ partner: string; version: number; title: string; body: string; sha256: string; name: string; role: string; email: string | null; consent: string; signed_at: string } | null>('partner_terms_copy', { p_token: token, p_version: version }) : null;
  if (!a) return new Response('Not found', { status: 404 });
  const body = `${a.body}\n\n\nSigned electronically for ${a.partner} by ${a.name}, ${a.role}, on ${longDate(a.signed_at)}, ${clockTime(a.signed_at)} (Toronto time).${a.email ? `\nEmail address on file: ${a.email}.` : ''}\n${a.consent}`;
  const pdf = textPdf(`BuyBack Program: signed copy, ${a.title.toLowerCase()}, version ${a.version}`, body, [`Signed copy of the ${a.title.toLowerCase()}, version ${a.version}, for ${a.partner}. Fingerprint (SHA-256) of the signed text:`, a.sha256]);
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="partner-terms-version-${a.version}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' } });
}
