import { PLAIN_BUTTON, plainPage as page } from '@/lib/plain-page';
import { dollars } from '@/server/site';
import { rpc } from '@/server/db';

// The stop link in a price alert email. GET shows what this address watches with a stop button for each (a link scanner
// stops nothing); POST stops one device, or all of them, which is also what a mail app's unsubscribe button sends.
interface Watch { id: string; device: string; price_cents: number | null }
const TOKEN = /^[0-9a-f]{64}$/, esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const invalid = () => page('This link is not valid', '<p>Open the link from your latest price alert email.</p>', 404);
const open = async (token: string) => (TOKEN.test(token) ? await rpc<{ watches: Watch[] } | null>('price_watch_open', { p_token: token }) : null);
const show = (title: string, watches: Watch[], said = '') => page(title, `${said ? `<p role="status">${said}</p>` : ''}${watches.length ? `<ul style="list-style:none;padding:0;margin:1.5rem 0;text-align:left">${watches.map((w) => `<li style="display:flex;gap:1rem;align-items:center;justify-content:space-between;border-top:1px solid #33425a;padding:.8rem 0"><span>${esc(w.device)}${w.price_cents ? `<br><small style="opacity:.75">We pay ${dollars(w.price_cents)} now</small>` : ''}</span><form method="post"><input type="hidden" name="id" value="${w.id}"><button aria-label="Stop the alert for ${esc(w.device)}" style="background:transparent;color:#fff;border:1px solid #8b99ad;border-radius:8px;padding:.6rem 1rem;font-size:1rem;cursor:pointer">Stop</button></form></li>`).join('')}</ul><form method="post"><button style="${PLAIN_BUTTON}">${watches.length === 1 ? 'Stop price alerts' : 'Stop all price alerts'}</button></form>` : ''}`);
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const d = await open((await ctx.params).token);
  if (!d) return invalid();
  return d.watches.length ? show('Your price alerts', d.watches) : show('You have no price alerts', [], 'We will not email you about a price.');
}
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!(await open(token))) return invalid();
  const raw = (await req.formData().catch(() => null))?.get('id');
  const id = typeof raw === 'string' && /^[0-9a-f-]{36}$/.test(raw) ? raw : null;
  await rpc('price_watch_stop', { p_token: token, p_id: id });
  const left = (await open(token))?.watches ?? [];
  return left.length ? show('Stopped', left, 'That alert is off. You still watch the devices below.') : show('Your price alerts are off', [], 'We will not email you about a price again unless you ask us to.');
}
