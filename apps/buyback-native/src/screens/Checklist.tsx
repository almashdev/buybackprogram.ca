import { useCallback, useEffect, useState } from 'react';
import type { IntakeTest, Item, Mark, StaffResult } from '../api';
import { api } from '../session';
import { useNav } from '../nav';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { later, salePhotos, unsentOf, useArrived } from '../uploads';
import { Badge, Button, Card, Details, Field, H1, Note, P, Screen, Sheet, Skeleton, Trouble, success } from '../ui';
import type { ScreenProps } from './types';
import { CheckList, CheckPage, SkipButton } from './CheckPage';
import { WORD, differs, needOf, nextOpen } from './check';
import { GRADE, exact } from './staff/sales/logic';
import { DataPhoto } from './staff/sales/files';

/** /staff/sales/[id]/test/[device]: the intake checklist for one device: start it, answer each check with its photos, finish, see the grade.
 *  The database says who may (Intake and Admins) and refuses an answer that is not complete; this screen mirrors its rules. */
export function Checklist({ params }: ScreenProps) {
  const { back } = useNav(); const device = params.device ?? '';
  const [t, setT] = useState<IntakeTest | null>(null); const [err, setErr] = useState<{ text: string; code: string } | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const r = await api.test(device); if (r.ok) { setT(r.data); setErr(null); } else setErr({ text: r.error, code: r.code }); }, [device]);
  useEffect(() => { load(); }, [load]); useArrived(device || 'none', load);
  if (err && !t) return <Screen><Trouble text={err.text} code={err.code} retry={load} /></Screen>;
  if (!t) return <Screen><Skeleton lines={3} /></Screen>;
  if (t.run?.status === 'open') return <StaffWalk key={t.run.id} t={t} device={device} reload={load} />;
  const d = t.device, g = t.run ? t.grade : null, self = t.self?.grade;
  return (
    <Screen>
      <H1>{`Device ${d.n}: ${[d.model_name, d.storage].filter(Boolean).join(', ')}`}</H1>
      <Card><Details rows={[['Described as', d.quoted], ['Offered', exact(d.unit_cents)], ['Accessories promised', [t.sale.box ? 'box' : '', t.sale.charger ? 'charger' : ''].filter(Boolean).join(', ') || 'none'],
        ['Price for this grade', d.graded_at && t.run ? (d.final_unit_cents === null ? 'No table price. Enter the final offer on the sale.' : exact(d.final_unit_cents)) : null], ['Accessories cut', d.accessory_cut_cents ? exact(d.accessory_cut_cents) : null]]} /></Card>
      {g ? <Card><Badge kind={g.overall === 'A' || g.overall === 'B' ? 'ok' : g.overall === 'C' ? 'warn' : 'bad'}>{GRADE[g.overall ?? 'A'] ?? ''}</Badge>
        {g.blocked?.length ? <Note kind="bad">{`Cannot be bought: ${g.blocked.map((b) => `${b.label} (${b.found ?? 'failed'})`).join('; ')}.`}</Note> : null}
        {g.drivers?.length ? <><P>What lowered the grade. The seller sees each one with its photos.</P><Details rows={g.drivers.map((x) => [x.label, x.found])} /></> : <P>Every check passed.</P>}
        {g.differences?.length ? <P quiet>{`Different from the seller's own test: ${g.differences.map((x) => `${x.label} (we found it ${x.here === 'pass' ? 'works' : 'fails'})`).join('; ')}.`}</P> : null}
        {g.skipped?.length ? <P quiet>{`Skipped: ${g.skipped.map((x) => `${x.label} (${x.reason})`).join('; ')}.`}</P> : null}</Card> : null}
      {self?.counts ? <Card><P>The seller's own test</P><P quiet>{`${self.counts.pass} passed, ${self.counts.fail} failed, ${self.counts.skipped} skipped.`}</P>{self.failed?.length ? <P quiet>{`Failed: ${self.failed.map((f) => f.label).join('; ')}.`}</P> : null}</Card> : null}
      {err ? <Note kind="bad">{err.text}</Note> : null}
      {t.os === null ? <Note kind="warn">The checklist is for phones and tablets. Grade this device with the grade form on the sale.</Note>
        : t.sale.status === 'received' ? <Button kind={t.run ? 'quiet' : 'primary'} title={t.run ? 'Test this device again' : 'Start the checklist'} busy={busy} onPress={async () => { setBusy(true); const r = await api.testStart(device); setBusy(false); if (r.ok) load(); else setErr({ text: r.error, code: r.code }); }} />
        : t.run ? null : <P quiet>Receive the device on the sale first. Then the checklist can start.</P>}
      <Button kind={t.run ? 'primary' : 'quiet'} title="Back to the sale" onPress={back} />
    </Screen>
  );
}

function StaffWalk({ t, device, reload }: { t: IntakeTest; device: string; reload: () => Promise<void> }) {
  const items = t.items, [res, setRes] = useState(t.results); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [wait, setWait] = useState<string | null>(null);
  // photos join their check on the server as they arrive
  useEffect(() => setRes((r) => Object.fromEntries(Object.entries({ ...t.results, ...r }).map(([k, v]) => [k, { ...v, doc_ids: t.results[k]?.doc_ids ?? v.doc_ids }]))), [t.results]);
  const seller = (i: Item) => (i.mirrors ? t.self?.results[i.mirrors]?.outcome : undefined);
  /** A check with the photos still on their way counted in: nobody waits for them to go on. */
  const withSent = (i: Item, r?: StaffResult): StaffResult | undefined => { const n = unsentOf([salePhotos(t.sale.id, device, i.key).group]); return n && (r || i.widget === 'photo') ? { ...(r ?? { outcome: 'pass', choice: null }), doc_ids: [...(r?.doc_ids ?? []), ...Array<string>(n).fill('sending')] } : r; };
  const needs = (i: Item, r: Record<string, StaffResult>) => needOf(i, withSent(i, r[i.key]), seller(i));
  const next = (r: Record<string, StaffResult>, from: number) => nextOpen(items.length, (k) => !!needs(items[k]!, r), from);
  const [at, setAt] = useState(() => next(t.results, 0)); const [from, setFrom] = useState(0);
  const go = (k: number) => { setErr(null); setFrom(Math.min(at, items.length - 1)); setAt(k); };
  const left = items.filter((i) => needs(i, res)), done = items.length - left.length;
  const send = async (m: Mark) => {
    const i = items[at]!; setBusy(true); const r = await api.testSave(device, m); setBusy(false);
    if (!r.ok) return setErr(r.error);
    success(); setErr(null);
    const was = res[i.key], outcome = m.choice ? i.choices?.find((o) => o.id === m.choice)?.outcome ?? 'pass' : m.outcome ?? null;
    const now: StaffResult = { outcome, choice: m.choice ?? null, value: m.text ? { text: m.text } : m.number ? { number: m.number } : {}, skip_reason: m.skip_reason ?? null, doc_ids: was?.doc_ids ?? [], scale_shown: !!m.scale_shown, retested: !!m.retested };
    const all = { ...res, [i.key]: now }; setRes(all);
    if (!needs(i, all)) go(next(all, at + 1)); // stay on the check while it still needs its photo or a second test
  };
  const cur = items[at];
  if (!cur) return (
    <CheckList items={items} results={res} open={go}
      head={<><H1>{left.length ? `${done} of ${items.length} checks done` : 'Every check is done'}</H1><P quiet>{left.length ? `Next: ${left[0]!.label} needs ${needs(left[0]!, res)}.` : 'Finishing grades and prices this device.'}</P></>}
      foot={<>{err ? <Note kind="bad">{err}</Note> : null}{wait && !err ? <Note kind="ok">{wait}</Note> : null}{left.length ? <Button title="Go on with the checks" onPress={() => go(next(res, from))} /> : <Button title="Finish the checklist" busy={busy} onPress={async () => { const w = later({ id: device, path: `/staff/devices/${device}/test/finish`, body: {}, waits: [`check:${t.sale.id}:${device}:`], label: `Device test of ${t.sale.code}`, href: `/staff/sales/${t.sale.id}/test/${device}` }); if (w) { setErr(w.ok ? null : w.text); return setWait(w.ok ? w.text : null); } setBusy(true); const r = await api.testFinish(device); setBusy(false); if (r.ok) { success(); await reload(); } else setErr(r.error); }} />}</>} />
  );
  return (
    <CheckPage key={cur.key} item={cur} at={at} total={items.length} answered={done} err={err} prev={at ? () => go(at - 1) : null} list={() => go(items.length)}>
      <StaffOne item={cur} r={res[cur.key]} seller={seller(cur)} need={res[cur.key] || cur.widget === 'photo' ? needs(cur, res) : null} on={needs(cur, res) ? null : () => go(next(res, at + 1))} busy={busy} send={send} sale={t.sale.id} device={device} />
      {!cur.blocking && cur.widget !== 'photo' && !res[cur.key] ? <SkipButton busy={busy} quick={['This model does not have it', 'The phone does not turn on']} onSkip={(why) => send({ item: cur.key, outcome: 'skipped', skip_reason: why })} /> : null}
    </CheckPage>
  );
}

function StaffOne({ item, r, seller, need, on, busy, send, sale, device }: { item: Item; r?: StaffResult; seller?: string; /** what the check still needs, once it is answered */ need: string | null; /** to the next check, when this one needs nothing more */ on: (() => void) | null; busy: boolean; send: (m: Mark) => Promise<void>; sale: string; device: string }) {
  const [v, setV] = useState(r?.value?.text ?? r?.value?.number ?? ''); const [look, setLook] = useState<string | null>(null);
  const w = item.widget ?? 'confirm', docs = r?.doc_ids ?? [], number = w === 'number', typed = w === 'text' || w === 'imei' || number;
  // the whole answer again, so a photo or a tick never loses what was answered
  const keep: Mark = { item: item.key, ...(r?.choice ? { choice: r.choice } : { outcome: (r?.outcome as Mark['outcome']) ?? 'pass' }), text: r?.value?.text, number: r?.value?.number, scale_shown: r?.scale_shown, retested: r?.retested };
  const photo = item.photo !== 'never' && (!!r || w === 'photo');
  const base = { item: item.key, scale_shown: r?.scale_shown, retested: r?.retested };
  return (
    <>
      {item.blocking ? <Badge kind="warn">Must pass to buy</Badge> : null}
      {seller ? <P quiet>{`The seller's own test: ${(WORD[seller] ?? seller).toLowerCase()}.`}</P> : null}
      {r && !typed ? <P>{`Answer: ${item.choices?.find((c) => c.id === r.choice)?.label ?? WORD[r.outcome ?? ''] ?? ''}${r.skip_reason ? ` (${r.skip_reason})` : ''}`}</P> : null}
      {need ? <Note kind="warn">{`This check needs ${need}.`}</Note> : null}
      {photo ? <Card>
        {docs.map((d, n) => <Button key={d} kind="quiet" title={`See photo ${n + 1}`} onPress={() => setLook(d)} />)}
        <MultiPhoto {...salePhotos(sale, device, item.key)} already={docs.length} label="Photos" />
        {on ? <Button title="Next check" onPress={on} /> : null}
        {item.scale && r?.outcome === 'fail' && docs.length ? <Button kind="quiet" title={r.scale_shown ? 'A ruler or coin is in the photo: yes' : 'A ruler or coin is in the photo'} busy={busy} onPress={() => send({ ...keep, scale_shown: !r.scale_shown })} /> : null}
      </Card> : null}
      {differs(r, seller) && !r?.retested ? <Button title="I tested it a second time" busy={busy} onPress={() => send({ ...keep, retested: true })} /> : null}
      {w === 'photo' ? null : <Card>
        {typed ? <><Field label={item.label} value={v} onChangeText={setV} keyboardType={w === 'text' ? undefined : 'number-pad'} autoCapitalize="characters" autoCorrect={false} maxLength={number ? 6 : 40} /><Button title="Save" busy={busy} disabled={!v.trim()} onPress={() => send({ ...base, outcome: 'pass', ...(number ? { number: v.trim() } : { text: v.trim() }) })} /></> : null}
        {w === 'confirm' ? <><Button title="Pass" kind={r && r.outcome !== 'pass' ? 'quiet' : 'primary'} busy={busy} onPress={() => send({ ...base, outcome: 'pass' })} /><Button kind="quiet" title="Fail" busy={busy} onPress={() => send({ ...base, outcome: 'fail' })} /></> : null}
        {(item.choices ?? []).map((c) => <Button key={c.id} kind={r?.choice === c.id ? 'primary' : 'quiet'} title={c.label} busy={busy} onPress={() => send({ ...base, choice: c.id })} />)}
      </Card>}
      <Sheet open={!!look} onClose={() => setLook(null)} title="Photo">{look ? <DataPhoto path={`/staff/ops/file/${look}`} alt={item.label} /> : null}</Sheet>
    </>
  );
}
