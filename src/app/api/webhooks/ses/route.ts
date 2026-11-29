import { isSnsUrl, sesEvents, verifySns } from '@almash/kit/email';
import { env } from '@/lib/env';
import { rpc } from '@/server/db';

// Bounces and complaints from Amazon SES (through SNS). The signature is checked on the raw body; anything else is refused.
export async function POST(req: Request) {
  const raw = await req.text();
  const v = await verifySns(raw, { topicArn: env.raw('SES_SNS_TOPIC_ARN') || undefined });
  if (!v.ok) return new Response('refused', { status: 403 });
  if (v.message.Type === 'SubscriptionConfirmation' && isSnsUrl(v.message.SubscribeURL)) { await fetch(v.message.SubscribeURL, { signal: AbortSignal.timeout(5000) }).catch(() => undefined); return new Response('ok'); }
  for (const e of sesEvents(v.message.Message)) await rpc('email_suppress', { p_address: e.email, p_reason: e.kind });
  return new Response('ok');
}
