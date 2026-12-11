import { useState } from 'react';
import { Text, View } from 'react-native';
import { H1, H2, P, Row, Screen, Button, Card, Note, Photo, Reveal, useTheme } from '../../../ui';
import { space, type } from '../../../theme';
import { useNav } from '../../../nav';
import { api } from '../../../session';
import type { ScreenProps } from '../../types';
import { ActionForm, Chips, Kv, Load, Pulled, Section, Tone, useLoad, type ActionDef } from './kit';
import { cad, matches, when } from './logic';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;
const SITE = 'https://buybackprogram.ca';

/** /staff/model: the finance model for Finance and Admin: assumptions, forecast and actuals. (The sheets download on the site; here the figures are shown.) */
export function StaffModel(_p: ScreenProps) {
  const s = useLoad<R>('/staff/model');
  return (
    <Load s={s}>{(d) => { const act = new Map<string, R>((d.actuals ?? []).map((a: R) => [a.month, a])); return (
      <Screen>
        <H1>Finance model</H1><P quiet>A forecast from the assumptions below, with the real figures of each month beside it once the month is over (taken on the 2nd from the statement).</P>
        <Section title="Assumptions">{d.assumptions.map((a: R) => <Card key={a.key}><Row title={a.label} trailing={a.unit === 'cents' ? cad(a.value) : a.unit === 'pct' ? `${a.value}%` : String(a.value)} />{d.set?.[a.key] ? <ActionForm a={d.set[a.key] as ActionDef} quiet onDone={s.reload} /> : null}</Card>)}</Section>
        <Section title="Forecast and actuals">{d.forecast.map((f: R) => { const a = act.get(f.month); return <Row key={f.month} title={String(f.month).slice(0, 7)} detail={`Devices ${f.devices}${a ? ` (${a.devices})` : ''} · Paid out ${cad(f.bought_cents)} · Sales ${cad(f.sold_cents)} · Costs ${cad(f.costs_cents)}`} trailing={`${cad(f.net_cents)}${a ? ` (${cad(a.net_cents)})` : ''}`} />; })}
          <P quiet>Figures in brackets are the month's actuals. Devices bought are stock until resold, so a month's actual net is cash, not profit.</P></Section>
        <Section title="Past months">{d.actuals.length ? d.actuals.map((a: R) => <Row key={a.month} title={String(a.month).slice(0, 7)} detail={`Devices ${a.devices} · Paid out ${cad(a.bought_cents)} · Sales ${cad(a.sold_cents)} · Costs ${cad(a.costs_cents)}`} trailing={cad(a.net_cents)} />) : <P quiet>The first month is taken on the 2nd of next month.</P>}</Section>
      </Screen>); }}</Load>
  );
}

/** /staff/activity: what happened, newest first. Pick a person to see only their activity. */
export function StaffActivity({ query }: ScreenProps) {
  const [actor, setActor] = useState(/^[0-9a-f-]{36}$/.test(query.actor ?? '') ? query.actor! : '');
  const s = useLoad<{ rows: R[]; bug: ActionDef }>(`/staff/activity${actor ? `?actor=${actor}` : ''}`, 30000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.rows} keyOf={(a) => String(a.id)} reload={s.reload} searchLabel="Search activity" search={(a, q) => matches([a.summary, a.actor_name], q)} empty={{ title: 'No activity yet.' }}
        header={<><H1>Activity</H1><P quiet>What happened, newest first. Pick a person to see only their activity.</P>
          {actor ? <Button kind="quiet" title="Show everyone" onPress={() => setActor('')} /> : null}
          {query.bug ? <Section title="Report a bug"><ActionForm a={d.bug} quiet /></Section> : null}</>}
        render={(a) => <Card onPress={a.url ? () => open(a.url) : undefined}><Row title={a.summary} detail={when(a.at)} trailing={a.actor_name} />
          {/^[0-9a-f-]{36}$/.test(a.actor) ? <Button kind="quiet" title={`Only ${a.actor_name}`} onPress={() => setActor(a.actor)} /> : null}</Card>} />
    )}</Load>
  );
}

/** /staff/scorecard: your measures for this month against the targets, where you work today and your tips. */
export function StaffScorecard(_p: ScreenProps) {
  const s = useLoad<R>('/staff/scorecard');
  return (
    <Load s={s}>{(d) => (
      <Screen>
        <H1>Scorecard</H1><P quiet>Your measures for this month against the team's targets. They count from the work you record in the portal, so a call or an email belongs in a note.</P>
        <Section title="Today"><ActionForm a={d.mode} quiet onDone={s.reload} /></Section>
        <Section title={`${d.name}, ${new Date(`${d.month}T12:00:00`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })}`}>
          {d.rows.length ? d.rows.map((r: R) => <Row key={r.kpi} title={r.label} detail={`Target ${r.target} ${r.unit}`} trailing={r.value === null ? 'no data yet' : `${r.value} ${r.unit}`} />) : <P quiet>Your role has no measures yet.</P>}
          {d.rows.map((r: R) => r.met === null ? null : <Tone key={r.kpi} tone={r.met ? 'ok' : 'warm'}>{`${r.label}: ${r.met ? 'on target' : 'below target'}`}</Tone>)}</Section>
        <Section title="Your tips"><P quiet>{`Sellers may tip the team from their payout: half to the salesperson, half to whoever received the device. Tips are paid with your pay. This month ${cad(d.tips.month_cents)}, in all ${cad(d.tips.total_cents)}.`}</P>
          {d.tips.rows.length ? d.tips.rows.map((r: R) => <Row key={`${r.code}${r.at}`} title={r.code} detail={`${r.why === 'sales' ? 'the sale' : r.why === 'handoff' ? 'receiving the device' : 'both'} · ${when(r.at)}`} trailing={cad(r.cents)} />) : <P quiet>No tips yet.</P>}</Section>
      </Screen>
    )}</Load>
  );
}

const SS: Record<string, 'ok' | 'warm' | 'muted'> = { passed: 'ok', open: 'warm', locked: 'muted' };
const SN: Record<string, string> = { passed: 'Passed', open: 'Open', locked: 'Locked' };
const bps = (n: number | null | undefined) => (n == null ? '' : `${Math.round(n / 100)}%`);

/** /staff/academy: short lessons for your role, each section ending with a quiz. */
export function StaffAcademy(_p: ScreenProps) {
  const s = useLoad<R>('/staff/academy'); const { open } = useNav();
  return (
    <Load s={s}>{(h) => { const mine = h.paths.filter((p: R) => p.mine); const shown = mine.length ? mine : h.paths; return (
      <Screen>
        <H1>Academy</H1><P quiet>{`Short lessons for your role, each section ending with a quiz. Pass a quiz with ${bps(h.pass_bps)} or more to open the next section. You can retake a quiz as often as you like.`}</P>
        {h.gate && !h.admin ? <Note kind="warn">Finish your path to open the rest of the portal.</Note> : null}
        {shown.length === 0 ? <P quiet>There is no path for your role yet. Lessons show here once they are written.</P> : null}
        {shown.map((p: R) => <Section key={p.code} title={`${p.title}: ${p.sections.filter((x: R) => x.status === 'passed').length} of ${p.sections.length} passed`}>
          {p.blurb ? <P quiet>{p.blurb}</P> : null}
          {p.sections.length === 0 ? <P quiet>This path has no sections yet.</P> : p.sections.map((x: R) => <View key={x.slug}><Row title={x.title} detail={`${x.lessons} lessons, ${x.questions} questions${x.best_bps != null ? `, best score ${bps(x.best_bps)}` : ''}`} onPress={x.status === 'locked' ? undefined : () => open(`/staff/academy/${x.slug}`)} /><Tone tone={SS[x.status] ?? 'muted'}>{SN[x.status] ?? x.status}</Tone></View>)}</Section>)}
      </Screen>); }}</Load>
  );
}

function Visual({ v }: { v: R }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text, fontWeight: '600', fontSize: type.body }}>{v.heading}</Text>
      {v.kind === 'flow' ? v.steps.map((x: R, i: number) => <P key={i}>{`${i + 1}. ${x.label}`}</P>) : null}
      {v.kind === 'dodont' ? v.pairs.map((x: R, i: number) => <View key={i}><Text style={{ color: c.ok, fontSize: type.body }}>{`Do: ${x.do}`}</Text><Text style={{ color: c.bad, fontSize: type.body }}>{`Do not: ${x.dont}`}</Text></View>) : null}
      {v.kind === 'icons' ? v.items.map((x: R, i: number) => <P key={i}>{x.text}</P>) : null}
      {v.kind === 'pic' ? <><Photo uri={v.src.startsWith('http') ? v.src : `${SITE}${v.src}`} alt={v.alt} ratio={v.w / v.h} />{(v.pins ?? []).map((p: R) => <P key={p.n}>{`${p.n}. ${p.label}`}</P>)}{v.text ? <P quiet>{v.text}</P> : null}</> : <P quiet>{v.alt}</P>}
    </View>
  );
}

/** /staff/academy/[slug]: the lessons of one section and its quiz. */
export function StaffAcademySection({ params }: ScreenProps) {
  const s = useLoad<R>(`/staff/academy/${encodeURIComponent(params.slug ?? '')}`); const { back } = useNav();
  const [ans, setAns] = useState<Record<number, number>>({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  return (
    <Load s={s}>{(x) => { const last = x.last; return (
      <Screen>
        <Button kind="quiet" title="Academy" onPress={back} />
        <H1>{x.title}</H1><Tone tone={SS[x.status] ?? 'muted'}>{SN[x.status] ?? x.status}</Tone>{x.blurb ? <P quiet>{x.blurb}</P> : null}
        {x.lessons.map((l: R, i: number) => (
          <Section key={l.id} title={`Lesson ${i + 1}: ${l.title}${l.seen ? ' (read)' : ''}`}>
            {l.scenes.map((sc: R, j: number) => <Reveal key={j} i={j}><View style={{ gap: space.xs }}>
              <P>{sc.caption}</P>{sc.say && sc.say !== sc.caption ? <P quiet>{sc.say}</P> : null}{(sc.points ?? []).map((p: string, k: number) => <P key={k}>{`• ${p}`}</P>)}
              {sc.image ? <Photo uri={sc.image.src.startsWith('http') ? sc.image.src : `${SITE}${sc.image.src}`} alt={sc.image.alt} /> : null}{sc.visual ? <Visual v={sc.visual} /> : null}</View></Reveal>)}
            {l.seen ? null : <Button kind="quiet" title="Mark as read" onPress={async () => { await api.post('staff', `/staff/academy/${x.slug}/seen`, { lesson: l.id }); s.reload(); }} />}
          </Section>))}
        <Section title="Quiz">
          {last ? <Note kind={last.passed ? 'ok' : 'bad'}>{`Your last try: ${last.correct} of ${last.total} right (${bps(last.score_bps)}). ${last.passed ? 'Passed.' : `The pass mark is ${bps(x.pass_bps)}: read the lessons again and retake the quiz.`}`}</Note> : <P quiet>{`Answer every question. The pass mark is ${bps(x.pass_bps)}.`}</P>}
          {x.questions.length === 0 ? <P quiet>This section has no quiz yet.</P> : <>
            {x.questions.map((q: R, i: number) => { const r = last?.results?.[i]; return (
              <Card key={q.id}><P>{`${i + 1}. ${q.prompt}`}</P>
                <Chips value={ans[i] === undefined ? '' : String(ans[i])} onPick={(v) => setAns((a) => ({ ...a, [i]: Number(v) }))} items={q.options.map((o: string, k: number) => ({ id: String(k), label: o }))} />
                {r ? <Note kind={r.right ? 'ok' : 'bad'}>{`${r.right ? 'Right last time.' : 'Wrong last time.'}${r.explain ? ` ${r.explain}` : ''}`}</Note> : null}</Card>); })}
            {err ? <Note kind="bad">{err}</Note> : null}
            <Button title="Send my answers" busy={busy} onPress={async () => {
              if (x.questions.some((_: R, i: number) => ans[i] === undefined)) return setErr('Answer every question, then send your answers.');
              setBusy(true); const r = await api.post('staff', `/staff/academy/${x.slug}/quiz`, { answers: x.questions.map((_: R, i: number) => ans[i]) }); setBusy(false);
              if (!r.ok) return setErr(r.error); setErr(null); setAns({}); s.reload(); }} /></>}
        </Section>
      </Screen>); }}</Load>
  );
}

/** /staff/guide: the guide book for your portal. */
export function StaffGuide({ query }: ScreenProps) {
  const s = useLoad<R[]>('/staff/guide'); const [pick, setPick] = useState(query.portal ?? ''); const { c } = useTheme();
  return (
    <Load s={s}>{(gs) => {
      if (!gs.length) return <Screen><H1>Guide</H1><P quiet>The guide for your portal is being written. It shows here once it is ready.</P></Screen>;
      const g = gs.find((x) => x.portal === pick) ?? gs[0]!;
      return (
        <Screen>
          <H1>{g.title}</H1>{g.blurb ? <P quiet>{g.blurb}</P> : null}
          {gs.length > 1 ? <Chips value={g.portal} onPick={setPick} items={gs.map((x) => ({ id: x.portal, label: x.title }))} /> : null}
          {g.sections.length ? g.sections.map((sec: R) => <Section key={sec.slug} title={sec.title}>
            {sec.blurb ? <P quiet>{sec.blurb}</P> : null}
            {sec.blocks.map((b: R, i: number) => b.t === 'h' ? <H2 key={i}>{b.text}</H2> : b.t === 'li' ? <Text key={i} style={{ color: c.text, fontSize: type.body, lineHeight: 22 }}>{`${b.n ? `${b.n}. ` : '• '}${b.text}`}</Text> : <P key={i}>{b.text}</P>)}</Section>) : <P quiet>This guide has no sections yet.</P>}
        </Screen>
      ); }}</Load>
  );
}
