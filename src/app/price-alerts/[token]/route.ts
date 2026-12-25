import { PLAIN_BUTTON, plainPage as page } from '@/lib/plain-page';
import { dollars } from '@/server/site';
import { rpc } from '@/server/db';

// The stop link in a price alert email. GET shows what this address watches with a stop button for each (a link scanner
// starts and stops nothing); POST starts them (confirm), stops one device, or stops all of them, which is also what a mail
// app's unsubscribe button sends.
interface Watch { id: string; device: string; price_cents: number | null; waiting: boolean }
const TOKEN = /^[0-9a-f]{64}$/, esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const invalid = () => page('This link is not valid', '<p>Open the link from your latest price alert email.</p>', 404);
const open = async (token: string) => (TOKEN.test(token) ? await rpc<{ watches: Watch[] } | null>('price_watch_open', { p_token: token }) : null);
const show = (title: string, watches: Watch[], said = '') => page(title, `${said ? `<p role="status">${said}</p>` : ''}${watches.length ? `<ul style="list-style:none;padding:0;margin:1.5rem 0;text-align:left">${watches.map((w) => `<li style="display:flex;gap:1rem;align-items:center;justify-content:space-between;border-top:1px solid #33425a;padding:.8rem 0"><span>${esc(w.device)}${w.price_cents ? `<br><small style="opacity:.75">We pay ${dollars(w.price_cents)} now</small>` : ''}</span><form method="post"><input type="hidden" name="id" value="${w.id}"><button aria-label="Stop the alert for ${esc(w.device)}" style="background:transparent;color:#fff;border:1px solid #8b99ad;border-radius:8px;padding:.6rem 1rem;font-size:1rem;cursor:pointer">Stop</button></form></li>`).join('')}</ul><form method="post"><button style="${PLAIN_BUTTON}">${watches.length === 1 ? 'Stop price alerts' : 'Stop all price alerts'}</button></form>` : ''}`);
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const d = await open((await ctx.params).token);
  if (!d) return invalid();
  if (d.watches.some((w) => w.waiting)) return page('Start your price alerts', `<p>We email you when one of these prices goes up:</p><ul style="list-style:none;padding:0">${d.watches.map((w) => `<li style="padding:.3rem 0">${esc(w.device)}</li>`).join('')}</ul><form method="post"><input type="hidden" name="confirm" value="1"><button style="${PLAIN_BUTTON}">Start my price alerts</button></form><p><small style="opacity:.75">Did not ask for this? Close this page. Nothing is sent, and the request ends by itself.</small></p>`);
  return d.watches.length ? show('Your price alerts', d.watches) : show('You have no price alerts', [], 'We will not email you about a price.');
}
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!(await open(token))) return invalid();
  const f = await req.formData().catch(() => null), id = f?.get('id') ?? null;
  if (f?.get('confirm') === '1') return show('Your price alerts are on', (await rpc<{ watches: Watch[] }>('price_watch_confirm', { p_token: token })).watches, 'We email you when a price goes up.');
  // a wrong id must not stop everything
  if (id !== null && !(typeof id === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))) return page('That did not work', '<p>Open the link from your email again, then press Stop.</p>', 400);
  await rpc('price_watch_stop', { p_token: token, p_id: id });
  const left = (await open(token))?.watches ?? [];
  return left.length ? show('Stopped', left, 'That alert is off. You still watch the devices below.') : show('Your price alerts are off', [], 'We will not email you about a price again unless you ask us to.');
}
