import { headers } from 'next/headers';
import { DOM_GUARD_SCRIPT } from '@almash/kit/client-error';
import { SHELL_MARK_SCRIPT } from '@/lib/native/shell';
import { MOTION_PAUSE_SCRIPT } from '@almash/kit/motion/runtime';
import { env } from '@/lib/env';

// Before React runs: the page survives the browser translating it (kit 0.1.7 client-error), and inside the store app
// <html data-shell="app"> is set before the first paint, and so is the remembered Pause animations choice (WCAG 2.2.2). Carries the request's nonce.
export async function DomGuard() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return <><script nonce={nonce} dangerouslySetInnerHTML={{ __html: DOM_GUARD_SCRIPT }} /><script nonce={nonce} dangerouslySetInnerHTML={{ __html: SHELL_MARK_SCRIPT }} /><script nonce={nonce} dangerouslySetInnerHTML={{ __html: MOTION_PAUSE_SCRIPT }} />
    {/* the public bot-check site key, read at run time so one image serves every environment */}
    <meta name="bb-turnstile" content={env.raw('NEXT_PUBLIC_TURNSTILE_SITE_KEY')} /></>;
}
