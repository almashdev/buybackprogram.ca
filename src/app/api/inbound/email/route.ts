import { createHmac, timingSafeEqual } from 'node:crypto';
import { rpc } from '@/server/db';
import { runMail } from '@/server/mail';
import { env } from '@/lib/env';
import { newWords } from '@almash/kit/mail-in';
import { HEADERS, sortMail } from '@/features/inbound/sort';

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
  const raws = b.headers && typeof b.headers === 'object' ? b.headers as Record<string, unknown> : {};
  const headers = Object.fromEntries(HEADERS.flatMap((k) => (typeof raws[k] === 'string' ? [[k, (raws[k] as string).slice(0, k === 'references' ? 4000 : 200)]] : [])));
  const from = s('from', 200) ?? '', subject = s('subject', 300) ?? '', text = s('text', 20_000) ?? '', bounce = s('bounce', 200) ?? '';
  // an empty or mailer-daemon bounce address is how mail servers send their own reports
  const why = sortMail({ from, subject, text, headers }) ?? (/^(mailer-daemon|postmaster)@/i.test(bounce) ? 'automatic' : null);
  const r = await rpc<{ matched: string }>('inbox_mail_in', { p: { from, name: s('name', 120), to: s('to', 200), subject, text, message_id: s('message_id', 300), auto: b.auto === true, why,
    // what they wrote now, without our email below it, and the emails of ours it answers
    words: newWords(text), in_reply_to: [headers['in-reply-to'], headers.references].filter(Boolean).join(' ') || null } });
  await runMail().catch(() => undefined);
  return Response.json({ ok: true, matched: r.matched });
}
