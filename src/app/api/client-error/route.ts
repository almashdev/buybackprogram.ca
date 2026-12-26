import { pageField } from '@almash/kit/track';
import { clientErrorKind, withPart } from '@almash/kit/client-error';
import { maskPersonal } from '@almash/kit/security';
import { env } from '@/lib/env';
import { allowed, clientKey } from '@/server/forms';
import { rpc } from '@/server/db';

// the masked words, with the part of the site that failed (kit withPart)
const said = (message: string, stack: unknown) => withPart(maskPersonal(message.slice(0, 2000)), typeof stack === 'string' ? stack : null, env.appUrl);

// Client error capture: the message and where it happened, with anything that looks personal masked.
export async function POST(req: Request) {
  const who = await clientKey();
  if (!(await allowed('client_error', who.key, 20, '1 hour'))) return new Response(null, { status: 204 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (b && typeof b.message === 'string') await rpc('client_error_log', { p: { message: said(b.message, b.stack), stack: typeof b.stack === 'string' ? maskPersonal(b.stack.slice(0, 6000)).slice(0, 2000) : null,
    path: pageField(b.path) ?? null, ua: who.ua?.slice(0, 200) ?? null } }).catch(() => undefined);
  // a real crash of the site's own code (kit clientErrorKind) adds to the open To do of its error (0067)
  if (b && typeof b.message === 'string' && clientErrorKind({ message: b.message, stack: typeof b.stack === 'string' ? b.stack : null, origin: env.appUrl }) === 'crash') {
    await rpc('site_error_log', { p: { kind: 'crash', path: pageField(b.path) || '/', message: said(b.message, b.stack) || 'error', digest: typeof b.digest === 'string' ? b.digest.slice(0, 100) : undefined } }).catch(() => undefined);
  }
  return new Response(null, { status: 204 });
}
