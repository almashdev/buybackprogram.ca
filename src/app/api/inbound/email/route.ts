import { createHmac, timingSafeEqual } from 'node:crypto';
import { rpc } from '@/server/db';
import { runMail } from '@/server/mail';
import { env } from '@/lib/env';

// Email sent to any of our addresses, passed on by the email worker (infra/cloudflare/email-forwarder). Signed with
// INBOUND_EMAIL_SECRET over "time.body"; older than 5 minutes, unsigned or with no secret set: refused (fails closed).
export async function POST(req: Request) {
  const secret = env.raw('INBOUND_EMAIL_SECRET'), raw = await req.text();
  const t = req.headers.get('x-bb-time') ?? '', sig = req.headers.get('x-bb-signature') ?? '';
  if (!secret || !/^[0-9]{10,13}$/.test(t) || Math.abs(Date.now() - Number(t.length === 10 ? Number(t) * 1000 : t)) > 300_000 || raw.length > 300_000) return new Response('refused', { status: 403 });
  const want = Buffer.from(createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex')), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return new Response('refused', { status: 403 });
  let b: Record<string, unknown>;
  try { b = JSON.parse(raw); } catch { return new Response('bad body', { status: 400 }); }
  const s = (k: string, n: number) => (typeof b[k] === 'string' ? (b[k] as string).slice(0, n) : null);
  const r = await rpc<{ matched: string }>('inbound_email_take', { p: { from: s('from', 200), name: s('name', 120), to: s('to', 200), subject: s('subject', 300), text: s('text', 20_000), message_id: s('message_id', 300), auto: b.auto === true } });
  await runMail().catch(() => undefined);
  return Response.json({ ok: true, matched: r.matched });
}
