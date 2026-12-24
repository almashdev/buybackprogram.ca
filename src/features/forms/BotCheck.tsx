'use client';
import Script from 'next/script';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

type Turnstile = { render: (el: HTMLElement, o: { sitekey: string }) => string | undefined; remove: (id: string) => void };
const noSubscribe = () => () => undefined;
const readSiteKey = () => document.querySelector('meta[name="bb-turnstile"]')?.getAttribute('content') ?? '';

// The bot check of every public form. It draws its own box, so a form that opens later on the page (a claimed quote, a
// price alert) gets one too; Cloudflare's automatic mode only finds boxes that are there when its script loads.
// The site key is read at run time from the page (src/lib/client-error/DomGuard.tsx), not baked into the build: the
// production image is built once in CI without it (go-live check, release 5). round: a new number after a refused send,
// because an answer works once.
export function BotCheck({ className = '', round = 0 }: { className?: string; round?: number }) {
  const key = useSyncExternalStore(noSubscribe, readSiteKey, () => '');
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = (window as unknown as { turnstile?: Turnstile }).turnstile;
    if (!ready || !key || !t || !box.current) return;
    const id = t.render(box.current, { sitekey: key });
    return () => { if (id) t.remove(id); };
  }, [ready, key, round]);
  return key ? <div className={className}><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="lazyOnload" onReady={() => setReady(true)} /><div ref={box} /></div> : null;
}
