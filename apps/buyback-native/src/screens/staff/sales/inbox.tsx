import { H1, P, Row, Screen, Card, Button } from '../../../ui';
import { useNav } from '../../../nav';
import type { ScreenProps } from '../../types';
import { ActionForm, Kv, Load, Pulled, Section, Tone, useLoad, type ActionDef } from './kit';
import { day, matches, sortUnanswered, waitWords, when } from './logic';
import { useMe } from '../../../auth';
import { mayOpen } from '../../../portals/menu';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;
const LIVE = 4000; // live chats: the list and the thread refresh every few seconds while the app is in front
const SRC: Record<string, string> = { price_table: 'price table', faq: 'FAQ', ai: 'assistant', handoff: 'hand-off', rule: 'automatic' };

/** /staff/chats: the live chats, waiting ones first. */
export function StaffChats(_p: ScreenProps) {
  const s = useLoad<{ rows: R[]; waiting: number; answered_by: R }>('/staff/chats', 6000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.rows} keyOf={(r) => r.id} reload={s.reload} searchLabel="Search chats" search={(r, q) => matches([r.name, r.first_line, r.path, r.owner_name], q)} empty={{ title: 'No chats yet.' }}
        header={<><H1>Chats</H1><P quiet>Waiting chats need a person.</P>
          <Section title="Last 30 days"><Kv rows={[['Waiting now', String(d.waiting)], ['Answered from the price table', String(d.answered_by.price_table)], ['Answered from the FAQ', String(d.answered_by.faq + d.answered_by.ai)], ['Answered by staff', String(d.answered_by.staff)]]} /></Section></>}
        render={(r) => <Card onPress={() => open(`/staff/chats/${r.id}`)}>
          <Row title={r.first_line ?? 'Chat'} detail={[r.name, r.has_email ? 'email given' : null, r.owner_name, r.path].filter(Boolean).join(' · ')} trailing={when(r.last_at)} />
          <Tone tone={r.status === 'waiting' ? 'hot' : r.status === 'open' ? 'ok' : 'muted'}>{r.status === 'waiting' ? ['waiting', r.waiting_since && `since ${when(r.waiting_since)}`].filter(Boolean).join(' ') : r.status}</Tone></Card>} />
    )}</Load>
  );
}

interface ChatData { chat: R; reply: ActionDef; close: ActionDef }
/** /staff/chats/[id]: the conversation. It refreshes every few seconds, and a reply shows in the visitor's chat window at once. */
export function StaffChat({ params }: ScreenProps) {
  const s = useLoad<ChatData>(`/staff/chats/${encodeURIComponent(params.id ?? '')}`, LIVE); const { open } = useNav();
  return (
    <Load s={s}>{(d) => { const c = d.chat; return (
      <Screen>
        <H1>Chat</H1><Tone tone={c.status === 'waiting' ? 'hot' : 'muted'}>{c.status}</Tone>
        <P quiet>Your reply shows in the visitor's chat window at once. Sign with your first name only; never name another business.</P>
        <Section title="Conversation">
          {c.messages.map((m: R) => <Card key={m.id}><P>{m.sender === 'visitor' ? c.name ?? 'Visitor' : m.sender === 'staff' ? m.staff ?? 'Staff' : `Assistant (${SRC[m.source ?? ''] ?? m.source ?? 'automatic'})`}</P><P quiet>{when(m.at)}</P><P>{m.body}</P></Card>)}
          {c.status !== 'closed' ? <ActionForm a={d.reply} quiet onDone={() => s.reload()} /> : null}
        </Section>
        <Section title="Visitor"><Kv rows={[['Name', c.name], ['Email', c.email], ['Lead', c.lead_id ? null : c.name ? 'none: they have an account' : 'none yet: the lead is made when they type an email address'], ['Started on', c.path], ['Started', when(c.created_at)], ['With', c.owner_name]]} />
          {c.lead_id ? <Button kind="quiet" title="Open the lead" onPress={() => open(`/staff/leads/${c.lead_id}`)} /> : null}
          {c.visitor ? <Button kind="quiet" title="See what they looked at" onPress={() => open(`/staff/visitors?vid=${c.visitor}`)} /> : null}</Section>
        {c.status !== 'closed' ? <Section title="Close"><ActionForm a={d.close} quiet onDone={() => s.reload()} /></Section> : null}
      </Screen>); }}</Load>
  );
}

/** /staff/unanswered: every lead with no first reply and every chat waiting for a person, longest wait first. */
export function StaffUnanswered(_p: ScreenProps) {
  const s = useLoad<{ rows: R[]; late_after_chat_minutes: number }>('/staff/unanswered', 6000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => { const rows = sortUnanswered<R & { kind: string; waiting_since: string }>(d.rows as any), late = rows.filter((r) => r.late).length; return (
      <Pulled data={rows} keyOf={(r) => `${r.kind}${r.id}`} reload={s.reload} searchLabel="Search" search={(r, q) => matches([r.name, r.preview], q)} empty={{ title: 'Everyone has an answer.' }}
        header={<><H1>Unanswered</H1><P quiet>{`Every lead with no first reply and every chat waiting for a person. A chat is late after ${d.late_after_chat_minutes} minutes; a lead is late after its reply target.`}</P><P>{`${rows.length} waiting${late ? `, ${late} late` : ''}`}</P></>}
        render={(r) => <Card onPress={() => open(r.url)}><Row title={`${r.name}: ${r.kind === 'chat' ? 'Chat' : 'Lead'}`} detail={r.preview ?? undefined} trailing={waitWords(r.minutes)} />{r.late ? <Tone tone="hot">late</Tone> : null}</Card>} />
    ); }}</Load>
  );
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
