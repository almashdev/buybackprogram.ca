import { readUnsubscribeToken } from '@/server/mail';
import { rpc } from '@/server/db';
import { PLAIN_BUTTON, plainPage as page } from '@/lib/plain-page';

// One click, from the email link (GET shows the button so link scanners do not unsubscribe people) or from the mail
// app's own unsubscribe button (POST, List-Unsubscribe-Post). Marketing from BuyBack Program only.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const email = readUnsubscribeToken((await ctx.params).token);
  if (!email) return page('This link is not valid', '<p>Open the link from your latest email.</p>', 404);
  return page('Stop marketing email?', `<form method="post"><button style="${PLAIN_BUTTON}">Unsubscribe</button></form><p style="opacity:.7">You will still get messages about a request you sent us.</p>`);
}
export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const email = readUnsubscribeToken((await ctx.params).token);
  if (!email) return page('This link is not valid', '<p>Open the link from your latest email.</p>', 404);
  await rpc('unsubscribe_email', { p_address: email });
  return page('You are unsubscribed', '<p>BuyBack Program will send you no more marketing email. It took effect at once.</p>');
}
