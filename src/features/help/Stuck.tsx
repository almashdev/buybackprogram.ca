'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

// "Stuck?" help on staff pages: after some minutes on one page with a form started but not sent, or after a few
// refused tries (a form showing an error), a small panel offers the guide, the assistant and a bug report. It shows
// once per page visit and closes for good on that page with "No thanks".
export function Stuck({ on, idleMinutes, errors }: { on: boolean; idleMinutes: number; errors: number }) {
  const path = usePathname();
  const [shownOn, setShownOn] = useState<string | null>(null);
  useEffect(() => {
    if (!on) return;
    let typed = false, refusals = 0;
    const show = () => setShownOn(path);
    const onInput = () => { typed = true; };
    const timer = setTimeout(() => { if (typed) show(); }, Math.max(idleMinutes, 1) * 60_000);
    const watch = new MutationObserver((m) => { for (const r of m) for (const n of r.addedNodes) if (n instanceof HTMLElement && (n.getAttribute('role') === 'alert' || n.querySelector?.('[role="alert"]'))) { refusals++; if (refusals >= Math.max(errors, 1)) show(); } });
    addEventListener('input', onInput, true);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => { clearTimeout(timer); removeEventListener('input', onInput, true); watch.disconnect(); };
  }, [on, idleMinutes, errors, path]);
  if (shownOn !== path) return null;
  return (
    <aside className="pc" role="status" aria-label="Help" style={{ position: 'fixed', left: 16, bottom: 16, zIndex: 40, maxWidth: 340, boxShadow: '0 8px 30px rgba(15,27,45,.18)' }}>
      <h2>Stuck on this page?</h2>
      <p className="pm" style={{ marginBottom: '.5rem' }}>Every task is in the guide, the assistant answers in a few words, and a bug report reaches the team with this page attached.</p>
      <p style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}><Link className="pb" href="/staff/guide">Open the guide</Link><Link className="pb" href={`/staff/activity?bug=1&from=${encodeURIComponent(path)}`}>Report a bug</Link>
        <button type="button" className="pb" onClick={() => setShownOn('closed')}>No thanks</button></p>
    </aside>
  );
}
