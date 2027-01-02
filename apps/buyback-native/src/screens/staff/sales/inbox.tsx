import { useRef, useState } from 'react';
import { View } from 'react-native';
import { HISTORY_KINDS, CHANNEL_WORD, INBOX_EMPTY, answerSubject, at, newestShown, updateTitle, waitFor, wayFirst, wayNow, type Channel, type HistoryRow, type InboxLine, type InboxList, type InboxTab, type InboxThread, type InboxWay } from '@almash/kit/inbox';
import { Button, Card, Chips, Disclosure, Empty, Field, H1, Note, P, Row, Screen, Sheet } from '../../../ui';
import { api } from '../../../session';
import { useNav } from '../../../nav';
import { space } from '../../../theme';
import type { ScreenProps } from '../../types';
import { ActionForm, Load, Pulled, Section, Tone, useLoad, useSettled, type ActionDef } from './kit';
import { day, matches, when } from './logic';
import { useMe } from '../../../auth';
import { mayOpen } from '../../../portals/menu';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;
type Tab = Exclude<InboxTab, 'link' | 'aside'> | 'aside';
const LIVE = 5000; // an open conversation refreshes every few seconds while the app is in front
const enc = encodeURIComponent;
const channels = (of: readonly Channel[]) => of.map((x) => CHANNEL_WORD[x] ?? x).join(', ');

/** /staff/inbox: chats, emails, forms and messages on a sale, one conversation a person, who waits first. `?c=` opens one; the old chat links do too. */
export function StaffInbox({ query, params, path }: ScreenProps) {
  const c = query.c ?? (params.id ? `chat:${params.id}` : null);
  return c ? <Thread key={c} start={c} /> : <List start={query.view === 'aside' ? 'aside' : path === '/staff/chats' ? 'all' : 'waiting'} />;
}

function List({ start }: { start: Tab }) {
  const [tab, setTab] = useState<Tab>(start), [q, setQ] = useState(''), [from, setFrom] = useState(0), find = useSettled(q.trim()), { open } = useNav();
  const s = useLoad<InboxList & { aside: number }>(`/staff/inbox?tab=${tab === 'aside' ? 'waiting' : tab}&from=${from}${find ? `&q=${enc(find)}` : ''}`, 10000);
  const pick = (id: string) => { setTab(id as Tab); setFrom(0); setQ(''); };
  const head = (n: InboxList['counts'] | null, aside: number) => <><H1>Inbox</H1>
    <Chips value={tab} onPick={pick} items={[{ id: 'waiting', label: 'Waiting', n: n?.waiting }, { id: 'mine', label: 'Mine', n: n?.mine }, { id: 'all', label: 'All' }, { id: 'aside', label: 'Emails set aside', n: aside }]} />
    {tab === 'waiting' ? <Button kind="quiet" title="Write to everybody who waits" onPress={() => open('/staff/inbox/write')} /> : null}</>;
  if (tab === 'aside') return <SetAside head={head(s.data?.counts ?? null, s.data?.aside ?? 0)} done={() => { void s.reload(); }} />;
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.rows} keyOf={(r) => r.c} reload={s.reload} empty={{ title: find ? 'No conversation has that.' : INBOX_EMPTY[tab] }}
        header={<>{head(d.counts, d.aside)}<Field label="Find a conversation" value={q} onChangeText={(v) => { setQ(v); setFrom(0); }} maxLength={80} speak={false} placeholder="Name, email, phone or words" autoCapitalize="none" autoCorrect={false} />
          {from > 0 || d.more ? <View style={{ flexDirection: 'row', gap: space.s }}>{from > 0 ? <Button kind="quiet" title="Newer" onPress={() => setFrom(Math.max(0, from - 50))} /> : null}{d.more ? <Button kind="quiet" title="Older" onPress={() => setFrom(from + 50)} /> : null}</View> : null}</>}
        render={(r) => <Card onPress={() => open(`/staff/inbox?c=${enc(r.c)}`)}>
          <Row title={`${r.unread ? '\u2022 ' : ''}${r.name ?? 'Visitor'}`} detail={`${r.ours ? 'You: ' : ''}${r.words}`} trailing={at(r.at)} />
          <P quiet>{[channels(r.channels), r.with, r.guess && `may be ${r.guess}`].filter(Boolean).join(' · ')}</P>
          {r.waits ? <Tone tone="hot">{`Waits ${waitFor(r.since)}`}</Tone> : null}</Card>} />
    )}</Load>
  );
}

/** Emails nobody selling a device writes: no lead was made of them, and Sales can still make one. */
function SetAside({ head, done }: { head: React.ReactNode; done: () => void }) {
  const s = useLoad<{ rows: Array<{ id: string; at: string; from: string; name: string | null; subject: string; text: string; why_text: string; act: ActionDef | null }> }>('/staff/leads-aside', 60000);
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.rows} keyOf={(e) => e.id} reload={s.reload} searchLabel="Search the emails" search={(e, q) => matches([e.subject, e.name, e.from, e.why_text], q)} empty={{ title: 'No email is set aside.' }}
        header={<>{head}<P quiet>They make no lead and get no answer. Press the button when one is a customer: they get our usual reply.</P></>}
        render={(e) => <Card>
          <Row title={e.subject || 'No subject'} detail={[e.name, e.from].filter(Boolean).join(', ')} trailing={when(e.at)} />
          <P quiet>{e.why_text}</P>
          {e.text && e.act ? <Disclosure title="Read it"><P>{e.text}</P></Disclosure> : null}
          {e.act ? <ActionForm a={e.act} onDone={() => { void s.reload(); done(); }} quiet /> : null}</Card>} />
    )}</Load>
  );
}

type Did = { ok: boolean; error?: string; c?: string };
async function send(body: R): Promise<Did> {
  const r = await api.post<{ data?: { c?: string } }>('staff', '/staff/inbox', body);
  return r.ok ? { ok: true, c: r.data.data?.c } : { ok: false, error: r.error };
}

/** One person's conversation: what was written on every channel, and the answer, which goes back the way they wrote. */
function Thread({ start }: { start: string }) {
  const [c, setC] = useState(start), [all, setAll] = useState(false), [bad, setBad] = useState(''), [busy, setBusy] = useState(''), [link, setLink] = useState(false);
  const s = useLoad<InboxThread & { close?: ActionDef[]; can_take?: boolean; can_done?: boolean }>(`/staff/inbox/thread?c=${enc(c)}`, LIVE), { open } = useNav();
  const act = async (name: string, body: R): Promise<boolean> => {
    setBad(''); setBusy(name);
    const r = await send(body);
    setBusy('');
    if (!r.ok) { setBad(r.error ?? 'That did not work.'); return false; }
    if (r.c && r.c !== c) setC(r.c); else await s.reload(); // linking changes the key of the conversation: follow it
    return true;
  };
  return (
    <Load s={s}>{(t) => { const shown = all ? t.lines : t.lines.slice(-6), joined = t.parts.filter((p) => p.link); return (
      <Screen onRefresh={s.reload}>
        <H1>{t.name ?? 'Visitor'}</H1>
        {t.waits ? <Tone tone="hot">{`Waits ${waitFor(t.since)}`}</Tone> : t.with ? <P quiet>{`With ${t.with}`}</P> : null}
        {t.card?.url || t.card?.records?.length ? <Card>
          {t.card.url ? <Row title={t.card.label} detail={[t.email, t.phone].filter(Boolean).join(' · ') || undefined} onPress={() => open(t.card!.url!)} /> : null}
          {(t.card.records ?? []).filter((r) => r.url !== t.card!.url).map((r) => <Row key={r.label} title={r.label} detail={r.status ?? undefined} onPress={r.url ? () => open(r.url!) : undefined} />)}</Card> : null}
        {t.can_link && t.guess ? <Card><P>{`Is this ${t.guess.label ?? 'the same person'}?`}</P>
          <Button title="Yes, link" busy={busy === 'yes'} onPress={() => act('yes', { action: 'do', do: 'link', c: t.c, to: t.guess!.key })} /><Button kind="quiet" title="Not them" busy={busy === 'no'} onPress={() => act('no', { action: 'do', do: 'unlink', c: t.c })} /></Card> : null}
        {t.lines.length > shown.length || t.more ? <Button kind="quiet" title={all ? 'These are the newest 200' : `Show ${t.lines.length - shown.length} earlier`} disabled={all} onPress={() => setAll(true)} /> : null}
        {shown.length ? shown.map((l, i) => <Line key={`${l.conv}${l.at}${i}`} l={l} who={t.name} subject={l.subject !== shown[i - 1]?.subject} />) : <P quiet>Nothing was written yet.</P>}
        {t.ways.length ? <Answer t={t} act={act} /> : null}
        {bad ? <Note kind="bad">{bad}</Note> : null}
        {t.can_done && t.waits ? <Button kind="quiet" title="No answer needed" busy={busy === 'done'} onPress={() => act('done', { action: 'do', do: 'done', c: t.c, at: newestShown(t.lines) })} /> : null}
        {t.can_take ? <Button kind="quiet" title={t.mine ? 'Give back' : t.with ? `Take from ${t.with}` : 'Take it'} busy={busy === 'take'} onPress={() => act('take', { action: 'do', do: t.mine ? 'release' : 'take', c: t.c })} /> : null}
        {(t.close ?? []).map((a) => <ActionForm key={a.values?.id ?? a.label} a={a} quiet onDone={() => s.reload()} />)}
        {t.can_link && !t.person ? <Button kind="quiet" title="Link to a customer" onPress={() => setLink(true)} /> : null}
        {t.can_link && joined.length ? <Disclosure title="Linked conversations">{joined.map((p) => <View key={p.conv} style={{ gap: space.xs }}><P>{`${CHANNEL_WORD[p.channel] ?? p.channel}, ${at(p.at)}`}</P>
          <Button kind="quiet" title="Not theirs" busy={busy === p.conv} onPress={() => act(p.conv, { action: 'do', do: 'unlink', conv: p.conv, c: p.conv })} /></View>)}</Disclosure> : null}
        <Sheet open={link} onClose={() => setLink(false)} title="Link to a customer"><Find not={t.c} pick={async (to) => { setLink(false); await act('link', { action: 'do', do: 'link', c: t.c, to }); }} /></Sheet>
      </Screen>); }}</Load>
  );
}

function Line({ l, who, subject }: { l: InboxLine; who: string | null; subject: boolean }) {
  return <Card><P quiet>{[l.note ? 'Only staff' : l.sent ? l.who ?? 'Us' : who ?? 'Visitor', CHANNEL_WORD[l.channel] ?? l.channel, at(l.at)].join(' · ')}</P>
    {l.subject && subject ? <Row title={l.subject} last /> : null}{l.body ? <P>{l.body}</P> : null}{l.state ? <Tone tone={/not|fail|bounce/i.test(l.state) ? 'bad' : 'muted'}>{l.state}</Tone> : null}</Card>;
}

function Answer({ t, act }: { t: InboxThread; act: (name: string, body: R) => Promise<boolean> }) {
  const [by, setBy] = useState(() => wayFirst(t)?.channel), [text, setText] = useState(''), [subject, setSubject] = useState<string | null>(null), [held, setHeld] = useState<InboxWay | null>(null), [missing, setMissing] = useState(''), [busy, setBusy] = useState(false);
  const going = useRef(false), way = wayNow(t.ways, by, held)!, mail = way.channel === 'email', title = subject ?? answerSubject(t.lines, 'Your message to BuyBack Program');
  const go = async () => {
    if (going.current) return;
    const need = [mail && !title.trim() && 'a subject', text.trim().length < (mail ? 2 : 1) && 'a message'].filter(Boolean).join(' and ');
    setMissing(need ? `Write ${need} first.` : '');
    if (need) return;
    going.current = true; setBusy(true);
    const ok = await act('send', mail ? { action: 'email', id: way.id, to: way.to, subject: title, body: text } : { action: 'do', do: 'reply', c: t.c, channel: way.channel, id: way.id, body: text });
    going.current = false; setBusy(false); setHeld(null);
    if (ok) { setText(''); setSubject(null); } // refused: what was typed stays
  };
  return (
    <Card>
      {t.ways.length > 1 ? <Chips value={way.channel} onPick={(id) => { const w = t.ways.find((x) => x.channel === id)!; setBy(w.channel); setHeld(text ? w : null); }} items={t.ways.map((w) => ({ id: w.channel, label: CHANNEL_WORD[w.channel] }))} /> : null}
      {mail ? <Field label="Subject" value={title} onChangeText={setSubject} maxLength={200} /> : null}
      <Field label={way.channel === 'chat' ? 'Answer in the chat' : `${CHANNEL_WORD[way.channel]} to ${way.to ?? 'them'}`} value={text} onChangeText={(v) => { setText(v); setHeld((h) => (v ? h ?? way : null)); }} multiline numberOfLines={4} maxLength={mail ? 20000 : 2000} />
      <Button title="Send" busy={busy} onPress={go} />
      {missing ? <Note kind="bad">{missing}</Note> : null}
    </Card>
  );
}

function Find({ not, pick }: { not: string; pick: (to: string) => void }) {
  const [q, setQ] = useState(''), find = useSettled(q.trim());
  return <View style={{ gap: space.m }}><Field label="Name, email or phone" value={q} onChangeText={setQ} maxLength={80} speak={false} autoCapitalize="none" autoCorrect={false} />{find.length > 1 ? <Found key={find} q={find} not={not} pick={pick} /> : <P quiet>Linking sends nothing to anybody.</P>}</View>;
}
function Found({ q, not, pick }: { q: string; not: string; pick: (to: string) => void }) {
  const s = useLoad<{ rows: Array<{ key: string; label: string; detail?: string }> }>(`/staff/inbox/find?q=${enc(q)}`);
  if (!s.data) return <P quiet>{s.err ?? 'Looking'}</P>;
  const rows = s.data.rows.filter((f) => f.key !== not);
  return rows.length ? <>{rows.map((f) => <Row key={f.key} title={f.label} detail={f.detail} onPress={() => pick(f.key)} />)}</> : <P quiet>Nobody by that name.</P>;
}

/** Everything of one seller, newest first: messages on every channel, their sales, the updates we sent and their visits. On the page of a sale. */
export function PersonHistory({ person }: { person: string }) {
  const [only, setOnly] = useState(''), [older, setOlder] = useState<HistoryRow[]>([]), [more, setMore] = useState<boolean | null>(null), [busy, setBusy] = useState(false), { open } = useNav();
  const at0 = `/staff/inbox/history?person=${enc(person)}&only=${only}`, s = useLoad<{ rows: HistoryRow[]; more: boolean }>(at0);
  if (!s.data) return <P quiet>{s.err ?? 'Loading'}</P>;
  const rows = [...s.data.rows, ...older], next = more ?? s.data.more;
  const load = async () => { setBusy(true); const r = await api.get<{ rows: HistoryRow[]; more: boolean }>('staff', `${at0}&before=${enc(rows[rows.length - 1]?.at ?? '')}`); setBusy(false); if (r.ok) { setOlder((o) => [...o, ...r.data.rows]); setMore(r.data.more); } };
  return <View style={{ gap: space.s }}>
    <Chips value={only || 'all'} onPick={(id) => { setOnly(id === 'all' ? '' : id); setOlder([]); setMore(null); }} items={HISTORY_KINDS.map(([id, label]) => ({ id: id || 'all', label }))} />
    {rows.length ? rows.map((r, i) => <Row key={`${r.at}${i}`} title={r.kind === 'update' ? updateTitle(r.title) : r.title ?? (r.note ? 'Note' : r.sent ? `From ${r.who ?? 'us'}` : 'From them')} detail={[r.channel && CHANNEL_WORD[r.channel], r.detail?.slice(0, 240), r.state].filter(Boolean).join(' · ') || undefined} trailing={at(r.at)} onPress={r.url ? () => open(r.url!) : undefined} />) : <Empty title="Nothing yet." />}
    {next ? <Button kind="quiet" title="Show more" busy={busy} onPress={load} /> : null}</View>;
}

/** /staff/todos: tasks the system raised and ones you add. */
export function StaffTodos(_p: ScreenProps) {
  const s = useLoad<{ rows: R[]; add: ActionDef; close: ActionDef; snooze: ActionDef }>('/staff/todos', 30000); const { open } = useNav(); const { roles } = useMe();
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.rows} keyOf={(t) => t.id} reload={s.reload} searchLabel="Search to-dos" search={(t, q) => matches([t.title, t.about, t.detail], q)} empty={{ title: 'Nothing to do.' }}
        header={<><H1>To do</H1><P quiet>Tasks the system raised (overdue replies, missed calls, the weekly price review) and ones you add. Many close themselves when the work is done.</P>
          <Section title="Add a to-do"><ActionForm a={d.add} quiet onDone={() => s.reload()} /></Section></>}
        render={(t) => <Card><Row title={t.title} detail={[t.about, t.detail, t.due ? `Due ${day(t.due)}` : null, t.assignee_name].filter(Boolean).join(' · ') || undefined} trailing={t.priority === 1 ? 'high' : t.priority === 3 ? 'low' : 'normal'} onPress={t.url && mayOpen(t.url, roles) ? () => open(t.url) : undefined} />
          {t.done_at ? <Tone tone="ok">done</Tone> : <><ActionForm a={d.close} values={{ id: t.id }} quiet onDone={() => s.reload()} /><ActionForm a={{ ...d.snooze, values: { days: '1' } }} values={{ id: t.id }} quiet onDone={() => s.reload()} /></>}</Card>} />
    )}</Load>
  );
}
