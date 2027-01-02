import { plainForm, readForm, SAVED, TITLE } from '@/features/email-choices/model';
import { PLAIN_BUTTON, plainPage } from '@/lib/plain-page';
import { readChoices, saveChoices } from '@/server/email-choices';
import { allowed, clientKey } from '@/server/forms';
import { readUnsubscribeToken } from '@/server/mail';

// The link "Choose which emails you get" in the footer of every email (0180). It is signed for one address, so it needs no
// sign-in; GET changes nothing. The page is neutral: a buyer and a seller each see only what they get.
type At = { params: Promise<{ token: string }> };
const invalid = () => plainPage('This link is not valid', '<p>Open the link from your latest email.</p>', 404);
const show = async (email: string, said = '') => {
  const d = await readChoices(email, null);
  const shop = d.groups.every((g) => g.audience === 'shop');
  return plainPage(TITLE, plainForm(d, PLAIN_BUTTON, said), 200, shop ? { href: '/shop', label: 'Back to the shop' } : undefined);
};
export async function GET(_req: Request, ctx: At) {
  const email = readUnsubscribeToken((await ctx.params).token);
  return email ? show(email) : invalid();
}
export async function POST(req: Request, ctx: At) {
  const email = readUnsubscribeToken((await ctx.params).token);
  if (!email) return invalid();
  if (!(await allowed('email_choices', (await clientKey()).key, 60, '1 hour'))) return plainPage('Too many tries', '<p>Wait a little, then press the button again.</p>', 429);
  const f = await req.formData().catch(() => null);
  const r = await saveChoices(email, null, f ? readForm(f) : {}, 'link');
  return r.ok ? show(email, SAVED) : plainPage('That was not saved', `<p>${r.message.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p><p><a href="" style="color:#FCD34D">Open your choices again</a></p>`, 422);
}
