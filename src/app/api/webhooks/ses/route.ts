import { isSnsUrl, verifySns } from '@almash/kit/email';
import { env } from '@/lib/env';
import { sesReports } from '@/lib/ses-events';
import { rpc } from '@/server/db';

// Bounces and complaints from Amazon SES (through SNS). The signature is checked on the raw body; anything else is refused.
// The topic is shared by every sender of the account: app.ses_event acts only on our own mail and ignores the rest.
export async function POST(req: Request) {
  const raw = await req.text();
  const v = await verifySns(raw, { topicArn: env.raw('SES_SNS_TOPIC_ARN') || undefined });
  if (!v.ok) return new Response('refused', { status: 403 });
  if (v.message.Type === 'SubscriptionConfirmation' && isSnsUrl(v.message.SubscribeURL)) { await fetch(v.message.SubscribeURL, { signal: AbortSignal.timeout(5000) }).catch(() => undefined); return new Response('ok'); }
  for (const e of sesReports(v.message.Message)) await rpc('ses_event', { ...e });
  return new Response('ok');
}
