import { useState } from 'react';
import type { Item, Mark, Result } from '../api';
import { choosePhoto } from '../pickers';
import { Button, Card, Field, H1, Note, P, Screen, success } from '../ui';
import { CheckList, CheckPage, SkipButton } from './CheckPage';
import { Buzz, Colours, MultiTouch, TouchGrid } from './DeviceTests';
import { askFor, nextOpen } from './check';

type Shot = (item: string, uri: string) => Promise<{ ok: boolean; outcome?: string; message: string }>;

/** The seller's own test of the phone, one check at a time. The phone runs the checks it can (touch, fingers, colours, vibration, screenshots); the
 *  others ask the website's question and are marked "manual", so the grade can tell an answer from a reading. */
export function Walk({ items, results, save, shot, finish }: { items: Item[]; results: Record<string, Result>; save: (m: Mark) => Promise<string | null>; shot: Shot; finish: () => Promise<string | null> }) {
  const [res, setRes] = useState(results); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const next = (r: Record<string, Result>, from: number) => nextOpen(items.length, (k) => !r[items[k]!.key], from);
  const [at, setAt] = useState(() => next(results, 0)); const [from, setFrom] = useState(0);
  const go = (k: number) => { setErr(null); setFrom(Math.min(at, items.length - 1)); setAt(k); };
  const answered = items.filter((i) => res[i.key]).length;
  const saved = (item: Item, outcome: string, choice?: string) => { success(); const r = { ...res, [item.key]: { outcome, choice: choice ?? null } }; setRes(r); go(next(r, at + 1)); };
  const send = async (m: Mark) => { const item = items[at]!; setBusy(true); const e = await save(m); setBusy(false); if (e) return setErr(e); saved(item, m.outcome ?? item.choices?.find((o) => o.id === m.choice)?.outcome ?? 'pass', m.choice); };
  const cur = items[at];
  if (!cur) return (
    <CheckList items={items} results={res} open={go}
      head={<><H1>{answered === items.length ? 'Check your answers' : `${answered} of ${items.length} checks done`}</H1><P quiet>Tap a check to do it again. Your final offer is only set after we inspect the phone, so these answers help us be fast and fair.</P></>}
      foot={<>{err ? <Note kind="bad">{err}</Note> : null}<Button title="Send my results" busy={busy} disabled={!answered} onPress={async () => { setBusy(true); const e = await finish(); setBusy(false); setErr(e); }} />{answered < items.length ? <Button kind="quiet" title="Go on with the checks" onPress={() => go(next(res, from))} /> : null}</>} />
  );
  return (
    <CheckPage key={cur.key} item={cur} at={at} total={items.length} answered={answered} err={err} prev={at ? () => go(at - 1) : null} list={() => go(items.length)}>
      <One item={cur} busy={busy} send={send} shot={shot} saved={(o) => saved(cur, o)} />
      <SkipButton busy={busy} quick={['This phone does not have it', 'I do not have what the check needs']} onSkip={(why) => send({ item: cur.key, outcome: 'skipped', skip_reason: why })} />
    </CheckPage>
  );
}

function One({ item, busy, send, shot, saved }: { item: Item; busy: boolean; send: (m: Mark) => void; shot: Shot; saved: (outcome: string) => void }) {
  const [asked, setAsked] = useState(false); const [reading, setReading] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [health, setHealth] = useState(''); const [type, setType] = useState(false);
  const w = item.widget ?? '', done = (r: { outcome: 'pass' | 'fail' }) => send({ item: item.key, ...r });
  const yesNo = (q: string, how?: string, yes = 'Yes', no = 'No', manual = true) => <Card>{how ? <P quiet>{how}</P> : null}<P>{q}</P><Button title={yes} busy={busy} onPress={() => send({ item: item.key, outcome: 'pass', ...(manual ? { value: { manual: true } } : {}) })} /><Button kind="quiet" title={no} busy={busy} onPress={() => send({ item: item.key, outcome: 'fail', ...(manual ? { value: { manual: true } } : {}) })} /></Card>;
  const choices = <Card>{(item.choices ?? []).map((o) => <Button key={o.id} kind="quiet" title={o.label} busy={busy} onPress={() => send({ item: item.key, choice: o.id })} />)}</Card>;
  if (w === 'touch_grid') return <TouchGrid done={done} />;
  if (w === 'multi_touch') return <MultiTouch done={done} />;
  if (w === 'pixels' || w === 'burn_in') return asked ? (item.choices?.length ? choices : yesNo('Did you see any dead dots, lines or dark patches?', undefined, 'No, the screen is clean', 'Yes, I saw some', false)) : <Colours greys={w === 'burn_in'} seen={() => setAsked(true)} />;
  if (w === 'vibration') return <><Buzz felt={() => setAsked(true)} />{asked ? yesNo('Did you feel the phone vibrate?', undefined, 'Yes', 'No', false) : null}</>;
  if (w === 'imei_shot' || w === 'battery_shot') {
    const add = async () => {
      const p = await choosePhoto(); if (!p) return;
      setReading(true); setMsg(null); const r = await shot(item.key, p.uri); setReading(false); setMsg(r.message);
      if (r.ok && (r.outcome === 'pass' || w === 'imei_shot')) saved(r.outcome ?? 'review'); else if (r.ok) setType(true);
    };
    const n = Number(health);
    return <Card><Button title={reading ? 'Reading the screenshot' : 'Add the screenshot'} busy={reading} onPress={add} />{msg ? <Note kind="warn">{msg}</Note> : null}
      {type ? <><Field label="Battery health, percent" value={health} onChangeText={(t) => setHealth(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={3} /><Button title="Save" busy={busy} disabled={!(n >= 1 && n <= 100)} onPress={() => send({ item: item.key, outcome: 'pass', number: health })} /></> : null}</Card>;
  }
  if (item.choices?.length) return choices;
  const a = askFor(item); return yesNo(a.q, a.how);
}
