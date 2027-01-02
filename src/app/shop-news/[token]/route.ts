import { PLAIN_BUTTON, plainPage } from '@/lib/plain-page';
import { rpc } from '@/server/db';

// The link in the emails about new shop devices. GET shows what this address gets and one button (a link scanner starts and stops
// nothing); POST starts it (confirm) or stops it, which is also what a mail app's unsubscribe button sends.
interface News { on: boolean; kinds: string; asked: string | null }
const TOKEN = /^[0-9a-f]{64}$/, SHOP = { href: '/shop', label: 'Back to the shop' };
const page = (title: string, body: string, status = 200) => plainPage(title, body, status, SHOP);
const invalid = () => page('This link is not valid', '<p>Open the link from your latest email.</p>', 404);
const read = async (token: string) => (TOKEN.test(token) ? await rpc<News | null>('shop_news_open', { p_token: token }) : null);
const stop = (label: string) => `<form method="post"><button style="${PLAIN_BUTTON}">${label}</button></form>`;
const off = () => page('These emails are off', '<p>We will not email you about new devices. You can ask again in the shop at any time.</p>');
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const d = await read((await ctx.params).token);
  if (!d) return invalid();
  if (d.asked) return page('Start your emails', `<p>We email you when new devices are in the shop: ${d.asked}. At most one email a day.</p><form method="post"><input type="hidden" name="confirm" value="1"><button style="${PLAIN_BUTTON}">Start my emails</button></form><p><small style="opacity:.75">Did not ask for this? Close this page. ${d.on ? 'Nothing changes' : 'Nothing is sent, and the request ends by itself'}.</small></p>${d.on ? `<p>You hear about: ${d.kinds}.</p>${stop('Stop all these emails')}` : ''}`);
  return d.on ? page('New devices by email', `<p>You hear about: ${d.kinds}.</p>${stop('Stop these emails')}`) : off();
}
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params, d = await read(token);
  if (!d) return invalid();
  const f = await req.formData().catch(() => null);
  if (f?.get('confirm') !== '1') { await rpc('shop_news_stop', { p_token: token }); return off(); }
  // pressed twice, or after the request ended: say how it stands
  if (!d.on && !d.asked) return page('This request has ended', '<p>Ask again in the shop, and press the button in the new email.</p>', 410);
  const now = await rpc<News>('shop_news_confirm', { p_token: token });
  return page('You are on the list', `<p>We email you when new devices are in the shop: ${now.kinds}. Every email has a link to stop.</p>`);
}
