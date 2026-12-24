import 'server-only';
import { ORIGIN } from '@/lib/site-seo';
import { longDate } from '@/lib/dates';
import { certificatePdf } from '@/lib/pdf';
import { CERT_CODE, WIPE, WIPE_ROLE, certCode } from '@/lib/wipe';
import { qrMatrix } from '@/portable/checklist/qr';
import { rpc } from './db';

interface Copy { sale_code: string; code: string; issued_at: string; devices: Array<{ n: number; model: string; storage: string | null; id_kind: string | null; id_tail: string | null; method: string; at: string; role: string | null }>; left_out: Array<{ n: number; model: string; storage: string | null; why: string }> }
const name = (d: { model: string; storage: string | null }) => [d.model, d.storage].filter(Boolean).join(', ');

/** The data-wipe certificate of a paid sale, for the holder of its private link. The database answers only when every device on it is recorded as erased. */
export async function wipeCertificatePdf(token: string): Promise<Response> {
  const c = await rpc<Copy | null>('wipe_certificate_copy', { p_token: token });
  if (!c) return new Response('Not found', { status: 404 });
  const url = `${ORIGIN}/certificate/${c.code}`;
  const pdf = certificatePdf({
    title: 'Data-wipe certificate', intro: 'BuyBack Program confirms that each device below was erased in the way and on the day shown.',
    facts: [['Sale', c.sale_code], ['Issued', longDate(c.issued_at)], ['Devices erased', String(c.devices.length)], ['Verification code', c.code]],
    head: ['No.', 'Device', 'IMEI or serial', 'How it was erased', 'Date', 'Recorded by'], widths: [26, 122, 92, 116, 92, 68],
    rows: c.devices.map((d) => [String(d.n), name(d), d.id_tail ? `${d.id_kind} ending ${d.id_tail}` : 'not on file', WIPE[d.method] ?? d.method, longDate(d.at), WIPE_ROLE[d.role ?? ''] ?? 'Staff']),
    notes: c.left_out.length ? ['', `Not covered: ${c.left_out.map((d) => `${d.n}. ${name(d)} (${d.why})`).join('; ')}.`] : [],
    check: { url, text: 'Check that this certificate is genuine: scan the code or open', qr: qrMatrix(url) }
  });
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="data-wipe-certificate-${c.sale_code}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow' } });
}

export interface Checked { code: string; issued_at: string; devices: Array<{ n: number; model: string; storage: string | null; method: string; at: string }> }
/** The public check of a code. Null: no such certificate, or its record was taken back. */
export async function checkCertificate(raw: string): Promise<Checked | null> {
  const code = certCode(raw);
  return code && CERT_CODE.test(code) ? rpc<Checked | null>('wipe_certificate_check', { p_code: code }) : null;
}
/** The words of the check, for the website page and the app. */
export function certificateWords(c: Checked | null): { title: string; text: string; head: string[]; rows: string[][]; note: string } {
  return c ? { title: 'This certificate is genuine', text: `Issued by BuyBack Program on ${longDate(c.issued_at)} for ${c.devices.length === 1 ? 'one device' : `${c.devices.length} devices`}. Verification code ${c.code}.`,
    head: ['Device', 'How it was erased', 'Date'], rows: c.devices.map((d) => [name(d), WIPE[d.method] ?? d.method, longDate(d.at)]), note: 'Check that the devices here match the certificate you were given. This page shows no name, sale number or device number.' }
    : { title: 'We cannot confirm this certificate', text: 'No valid certificate has this code. Check the code against the certificate: it has 16 letters and digits in groups of four.', head: [], rows: [], note: 'If the code is right and this page still says no, the certificate is not valid.' };
}
