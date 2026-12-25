'use client';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';
import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { addSeen, countShown, mayShow, nextGame, savedPrize, type GameCfg, type GameKind, type GameMemory, type PrizeWord } from './rules';
import { saveBonus, track, visitorId } from '@/features/track/Beacon';

// The lead-capture prize games (ported from the platform's games). The browser only decides when to show one and
// plays the animation; the database draws the prize (POST /api/game) and gives the code when the visitor leaves an
// email address. The prize is a bonus added to what we pay for a device.
const GameStage = dynamic(() => import('./GameStage'), { ssr: false });
const TITLES: Record<GameKind, { title: string; pitch: string }> = {
  wheel: { title: 'Spin for a bonus', pitch: 'Every spin wins extra money on top of your offer.' },
  scratch: { title: 'Scratch for a bonus', pitch: 'Scratch the card. Every card wins extra on your sale.' },
  cups: { title: 'Find the bonus', pitch: 'Watch the cups, then pick one. Every cup hides a bonus.' },
  plinko: { title: 'Drop for a bonus', pitch: 'Drop the disc. Every slot is extra money on your sale.' },
  coin: { title: 'Flip for a bonus', pitch: 'Call heads or tails. Every flip wins.' },
  dice: { title: 'Roll for a bonus', pitch: 'Roll the dice. Every roll wins extra on your sale.' },
  slots: { title: 'Pull for a bonus', pitch: 'Three reels. Every pull wins.' },
  mystery: { title: 'Pick a box', pitch: 'Three boxes. Every box holds a bonus.' },
  jar: { title: 'Guess the cookies', pitch: 'Guess how many cookies are in the jar. Every guess wins a bonus.' }
};
const KEY = 'bb.game', VISIT = 'bb.visit';
const read = <T,>(s: Storage, k: string, d: T): T => { try { return JSON.parse(s.getItem(k) ?? '') as T; } catch { return d; } };
const write = (s: Storage, k: string, v: unknown) => { try { s.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
interface ServerCfg { on: boolean; pages: number; seconds: number; exit: boolean; per_visit: number; reshow_days: number }
interface Draw { token: string; prize: { id: string; label: string; short: string }; slots: string[] }

export default function GameGate() {
  const path = usePathname();
  const [cfg, setCfg] = useState<GameCfg | null>(null);
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const [kind, setKind] = useState<GameKind>('wheel');
  const [draw, setDraw] = useState<Draw | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; label: string } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reduced, setReduced] = useState(false);
  const exit = useRef(false), drawing = useRef(false), shown = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => { void fetch('/api/game').then((r) => r.json()).then((c: ServerCfg) => setCfg({ on: c.on, pages: c.pages, seconds: c.seconds, exit: c.exit, per_day: c.per_visit })).catch(() => undefined); }, []);
  const start = useCallback(async () => {
    if (drawing.current) return;
    drawing.current = true; setRevealed(false); setDone(null); setErr('');
    // the game's code and styles load before the card shows, so the card does not grow on screen
    const [r] = await Promise.all([fetch('/api/game', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'start', visitor: visitorId() }) }).then((x) => x.json()).catch(() => ({ ok: false })) as Promise<Draw & { ok: boolean; reason?: string }>, import('./GameStage').catch(() => null)]);
    drawing.current = false;
    const m = read<GameMemory>(localStorage, KEY, {});
    if (!r.ok) { if (r.reason === 'claimed') write(localStorage, KEY, { ...m, claimedAt: Date.now() }); setTeaser(false); return; }
    const k = nextGame({ seen: m.seen, last: m.last, r: Math.random });
    if (!k) return;
    setKind(k); setDraw(r);
    write(localStorage, KEY, { ...countShown(m, Date.now()), seen: addSeen(m.seen, k), last: k });
    shown.current = true; setOpen(true); track('step', { step: 'game_shown' });
  }, []);

  useEffect(() => {
    if (!cfg) return;
    const now = Date.now();
    const v = read<{ pages: number; startedAt: number }>(sessionStorage, VISIT, { pages: 0, startedAt: now });
    v.pages += 1; write(sessionStorage, VISIT, v);
    const t0 = setTimeout(() => setSaved(savedPrize(read<GameMemory>(localStorage, KEY, {}), now)?.label ?? null), 0);
    // a game never opens by itself: a small button is offered, and not to somebody who is filling in a form
    const busyForm = () => !!document.querySelector('#claim, [data-form-done], form input:focus, form textarea:focus, form select:focus');
    const check = () => { if (!shown.current && !busyForm() && mayShow(cfg, read<GameMemory>(localStorage, KEY, {}), { ...v, exit: exit.current }, Date.now())) setTeaser(true); };
    const t = setTimeout(check, 1200);
    const timer = setTimeout(check, Math.max(0, cfg.seconds * 1000 - (now - v.startedAt)) + 300);
    const leave = (e: MouseEvent) => { if (e.clientY <= 0) { exit.current = true; check(); } };
    document.addEventListener('mouseout', leave);
    return () => { clearTimeout(t0); clearTimeout(t); clearTimeout(timer); document.removeEventListener('mouseout', leave); };
  }, [path, cfg]);
  useEffect(() => { if (open) box.current?.focus(); }, [open]);
  useEffect(() => { const q = window.matchMedia('(prefers-reduced-motion: reduce)'); const t = setTimeout(() => setReduced(q.matches), 0); return () => clearTimeout(t); }, []);

  const close = () => { setOpen(false); setTeaser(false); shown.current = false; write(localStorage, KEY, { ...read<GameMemory>(localStorage, KEY, {}), closedAt: Date.now() }); };
  const reveal = () => {
    setRevealed(true);
    if (draw) { write(localStorage, KEY, { ...read<GameMemory>(localStorage, KEY, {}), won: { label: draw.prize.label, at: Date.now() } }); setSaved(draw.prize.label); }
  };
  async function claim(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr('');
    const f = new FormData(e.currentTarget);
    const r = (await fetch('/api/game', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'claim', token: draw?.token, first_name: f.get('first_name'), email: f.get('email'), marketing: f.get('marketing') === 'on', path: location.pathname }) })
      .then((x) => x.json()).catch(() => ({ ok: false, message: 'That did not work. Try again.' }))) as { ok: boolean; code?: string; label?: string; message?: string };
    setBusy(false);
    if (!r.ok || !r.code) { setErr(r.message ?? 'That did not work. Try again.'); return; }
    saveBonus(r.code); setDone({ code: r.code, label: r.label ?? '' }); setSaved(null);
    write(localStorage, KEY, { ...read<GameMemory>(localStorage, KEY, {}), claimedAt: Date.now() }); track('step', { step: 'game_claimed' });
  }
  const prize: PrizeWord | null = draw ? { key: draw.prize.short, short: draw.prize.short, label: draw.prize.label } : null;
  const prizes: PrizeWord[] = draw ? [...new Set(draw.slots)].map((s) => ({ key: s, short: s, label: s === draw.prize.short ? draw.prize.label : s })) : [];

  return (
    <>
      {saved && !open ? <div className="game-badge" data-ak-float="bl" data-ak-kind="game" data-ak-slot="0"><button type="button" className="btn" onClick={() => void start()}>Your bonus is saved: claim it</button></div>
        : teaser && !open ? <div className="game-badge" data-ak-float="bl" data-ak-kind="game" data-ak-slot="0"><button type="button" className="btn" onClick={() => void start()}>Win a bonus</button></div> : null}
      {open && draw && prize ? (
        <div className="game" data-ak-card="" data-ak-kind="game" role="dialog" aria-modal="false" aria-labelledby="game-h" onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
          <div className="box" ref={box} tabIndex={-1}>
            <button type="button" className="x" aria-label="Close the game" onClick={close}>×</button>
            {done ? (
              <div className="center">
                <h2 id="game-h">Your bonus code</h2>
                <p className="code">{done.code}</p>
                <p>{done.label}. We emailed it to you too. Get your quote and send your request with this email address: the bonus is added to your offer by itself.</p>
                <p style={{ marginTop: '.8rem' }}><Link className="btn" href="/#estimator" onClick={close}>Get my quote</Link></p>
              </div>
            ) : !revealed ? (
              <div className="center" data-game={kind}>
                <h2 id="game-h">{TITLES[kind].title}</h2>
                <p className="muted">{TITLES[kind].pitch}</p>
                <GameStage kind={kind} prize={prize} prizes={prizes.length ? prizes : [prize]} reduced={reduced} onReveal={reveal} />
              </div>
            ) : (
              <div>
                <h2 id="game-h">You won</h2>
                <p><strong>{draw.prize.label}</strong>. Tell us where to send your code.</p>
                <form onSubmit={claim}>
                  <label className="field">First name<input type="text" name="first_name" autoComplete="given-name" maxLength={60} /></label>
                  <label className="field">Email address<input id="bb-game" type="email" name="email" autoComplete="email" required /></label><AppleRelayNote inputId="bb-game" className="text-xs" />
                  <label className="field" style={{ display: 'flex', gap: '.5rem' }}><input type="checkbox" name="marketing" style={{ width: '1.25rem', padding: 0, margin: 0 }} /> Also send me price updates. Unsubscribe in one click.</label>
                  {err ? <p className="note bad" role="alert">{err}</p> : null}
                  <button className="btn" disabled={busy}>{busy ? 'Sending' : 'Send my code'}</button>
                  <p className="small">One code per person. See the <Link href="/privacy">privacy policy</Link>.</p>
                </form>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
