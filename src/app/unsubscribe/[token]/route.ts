import { readUnsubscribeToken } from '@/server/mail';
import { rpc } from '@/server/db';

const page = (title: string, body: string, status = 200) => new Response(`<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} | BuyBack Program</title></head><body style="margin:0;font-family:system-ui,sans-serif;background:#0F1B2D;color:#fff;display:grid;place-items:center;min-height:100dvh"><main style="max-width:28rem;padding:2rem;text-align:center"><p style="font-weight:800;font-size:1.25rem">BuyBack<span style="color:#F59E0B">Program</span></p><h1 style="font-size:1.5rem">${title}</h1>${body}<p><a href="/" style="color:#FCD34D">Back to the site</a></p></main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

// One click, from the email link (GET shows the button so link scanners do not unsubscribe people) or from the mail
// app's own unsubscribe button (POST, List-Unsubscribe-Post). Marketing from BuyBack Program only.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const email = readUnsubscribeToken((await ctx.params).token);
  if (!email) return page('This link is not valid', '<p>Open the link from your latest email.</p>', 404);
  return page('Stop marketing email?', '<form method="post"><button style="background:#F59E0B;color:#0F1B2D;font-weight:700;border:0;border-radius:8px;padding:.9rem 1.6rem;font-size:1rem;cursor:pointer">Unsubscribe</button></form><p style="opacity:.7">You will still get messages about a request you sent us.</p>');
}
export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const email = readUnsubscribeToken((await ctx.params).token);
  if (!email) return page('This link is not valid', '<p>Open the link from your latest email.</p>', 404);
  await rpc('unsubscribe_email', { p_address: email });
  return page('You are unsubscribed', '<p>BuyBack Program will send you no more marketing email. It took effect at once.</p>');
}
