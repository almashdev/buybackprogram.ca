'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MessageCircle } from 'lucide-react';
import { ChatNudge } from '@almash/kit/chat/nudge';
import { track, visitorId } from '@/features/track/Beacon';
import { chatLines } from './chat-lines';
import { CHAT_KEY, onChatEnd } from './chat-key';

// The public chat. Prices are answered from the price table by the database; other questions are answered from our
// FAQ, and anything else goes to a person, who replies here or by email. The chat is kept on this device by its token.
interface Msg { id: number; sender: 'visitor' | 'bot' | 'staff'; body: string; name: string | null }
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };

export default function ChatWidget() {
  const [on, setOn] = useState(false);
  const path = usePathname() ?? '/';
  const [greeting, setGreeting] = useState('');
  const [said, setSaid] = useState('');   // the line that the visitor answered
  const [known, setKnown] = useState(false);   // a conversation from before: the chat does not speak first
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [status, setStatus] = useState<'open' | 'waiting' | 'closed'>('open');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { void fetch('/api/chat').then((r) => r.json()).then((c: { on: boolean; greeting: string }) => { setKnown(read(CHAT_KEY) !== null); setOn(c.on); setGreeting(c.greeting); }).catch(() => undefined); }, []);
  const load = useCallback(async () => {
    const t = read(CHAT_KEY); if (!t) return;
    const r = await fetch(`/api/chat?t=${t}`, { cache: 'no-store' }).catch(() => null);
    if (read(CHAT_KEY) !== t) return;   // signed out while it was on its way
    if (r?.status === 404) { write(CHAT_KEY, null); setMsgs([]); setStatus('open'); return; }
    if (!r?.ok) return;   // the next read in a few seconds tries again
    const v = (await r.json()) as { status: 'open' | 'waiting' | 'closed'; messages: Msg[] };
    if (v.status === 'closed') { write(CHAT_KEY, null); }
    setStatus(v.status); setMsgs(v.messages);
  }, []);
  // signed out, here or in another tab: nothing of that person stays on the page
  useEffect(() => onChatEnd(() => { setMsgs([]); setStatus('open'); setOpen(false); }), []);
  useEffect(() => { if (!open) return; const first = setTimeout(() => void load(), 0); const i = setInterval(() => { if (!document.hidden) void load(); }, 5000); return () => { clearTimeout(first); clearInterval(i); }; }, [open, load]);
  useEffect(() => { list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); }, [msgs]);
  useEffect(() => { if (!open) return; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [open]);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget; const body = String(new FormData(f).get('body') ?? '').trim();
    if (!body) return;
    setBusy(true); setErr('');
    const r = (await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: read(CHAT_KEY), body, visitor: visitorId(), path: location.pathname }) })
      .then((x) => x.json()).catch(() => ({ ok: false, message: 'We could not reach the chat. Check your connection.' }))) as { ok: boolean; token?: string; message?: string };
    setBusy(false);
    if (!r.ok || !r.token) { setErr(r.message ?? 'That did not go through.'); return; }
    if (!read(CHAT_KEY)) track('step', { step: 'chat_started' });
    write(CHAT_KEY, r.token); f.reset(); await load();
  }
  if (!on) return null;
  return (
    <div className="print:hidden" data-ak-float="br" data-ak-slot="0" data-open={open ? 'true' : 'false'} style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <ChatNudge name="BuyBack" path={path} lines={chatLines(path)} off={open || known || msgs.length > 0} onChat={(line) => { setSaid(line); setOpen(true); }} />
      {open ? (
        <section role="dialog" aria-label="Chat with us" className="w-[min(360px,calc(100vw-32px))] h-[min(520px,75vh)] bg-card rounded-xl shadow-2xl border border-border flex flex-col">
          <header className="flex items-center justify-between bg-navy text-white rounded-t-xl px-4 py-3">
            <p className="font-semibold">Ask us anything</p>
            <button type="button" className="min-w-11 min-h-11 text-xl" aria-label="Close the chat" onClick={() => setOpen(false)}>×</button>
          </header>
          <ol ref={list} className="flex-1 overflow-y-auto p-3 space-y-2 text-sm" aria-live="polite">
            <li className="bg-secondary text-navy rounded-lg px-3 py-2 mr-8">{said || greeting || 'Hi. Ask me what your device is worth, or anything about selling it.'}</li>
            {msgs.map((m) => <li key={m.id} className={`rounded-lg px-3 py-2 whitespace-pre-wrap ${m.sender === 'visitor' ? 'bg-amber/20 text-navy ml-8' : 'bg-secondary text-navy mr-8'}`}>{m.sender === 'staff' && m.name ? <b className="block text-xs mb-1">{m.name}</b> : null}{m.body}</li>)}
            {status === 'waiting' ? <li className="text-xs text-grey-text text-center">A person on our team will reply here or by email.</li> : null}
          </ol>
          <form onSubmit={send} className="border-t border-border p-2 flex gap-2">
            <label htmlFor="chat-body" className="sr-only">Your message</label>
            <input id="chat-body" name="body" maxLength={1000} autoComplete="off" enterKeyHint="send" placeholder="iPhone 13, 128GB, good" className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-border text-navy" />
            <button data-bm="primary" className="bg-amber text-navy font-semibold px-4 rounded-lg min-h-11" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined}>{busy ? '...' : 'Send'}</button>
          </form>
          {err ? <p role="alert" className="text-xs text-destructive px-3 pb-2">{err}</p> : null}
        </section>
      ) : <button type="button" onClick={() => setOpen(true)} className="fab" aria-label="Chat with us"><MessageCircle className="w-5 h-5" aria-hidden="true" /><span className="fab__w">Chat with us</span></button>}
    </div>
  );
}
