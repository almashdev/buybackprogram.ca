import Link from 'next/link';
import type { ListOptions } from '@almash/kit/list';
import { isoDay } from '@almash/kit/time';
import { nearDay } from '@/lib/dates';
import { ActForm } from './Act';
import { Badge, Table } from './ui';
import { handledBy } from './menu';

export interface Todo { id: string; title: string; about?: string | null; detail: string | null; due: string | null; priority: number; done_at: string | null; url: string | null; assignee_name: string | null }
const today = () => isoDay();
const due = (t: Todo, now: string) => t.due ? t.due.slice(0, 10) === now ? 'Today' : <><span style={{ whiteSpace: 'nowrap' }}>{nearDay(t.due)}</span>{t.due.slice(0, 10) < now && !t.done_at ? <> <Badge tone="bad">late</Badge></> : null}</> : null;
const about = (t: Todo) => [t.about, t.detail].filter(Boolean).join('. ');
const acts = (t: Todo) => <><ActForm call="staff_do" name="todo_close" hidden={{ id: t.id }} label="Done" inline /><ActForm call="staff_do" name="todo_snooze" hidden={{ id: t.id, 'n:days': '1' }} label="Tomorrow" inline /></>;
/** The same to-dos as rows under the Today head: the whole row opens its record, the buttons sit beside it. */
export function TodoRows({ rows, empty, role }: { rows: Todo[]; empty: string; role: string }) {
  if (!rows.length) return <p className="pm pe">{empty}</p>;
  const now = today();
  return <ul className="today-rows">{rows.map((t) => { const who = t.url ? handledBy(role, t.url) : null, when = due(t, now); return <li key={t.id} className="today-row">
    <div className="today-row__main">{t.url && !who ? <Link href={t.url} className="today-row__open">{t.title}</Link> : <p className="today-row__open--none">{t.title}</p>}
      {about(t) ? <p className="pm">{about(t)}</p> : null}{who ? <p className="pm">{who} handles this.</p> : null}
      {t.priority === 1 || when || t.assignee_name ? <p className="pm">{t.priority === 1 ? <><Badge tone="hot">high</Badge> </> : null}{when}{t.assignee_name ? <>{when ? ', ' : ''}{t.assignee_name}</> : null}</p> : null}</div>
    <div className="today-row__acts">{acts(t)}</div></li>; })}</ul>;
}
/** The to-do list on its own page: what, who it is about, when, and done or tomorrow in one press. */
export function Todos({ rows, empty, caption, role, list }: { list?: ListOptions; rows: Todo[]; empty: string; caption: string; role: string }) {
  const now = today();
  return <Table caption={caption} list={list} rows={rows} empty={empty} cols={[
    { head: 'Task', cell: (t) => { const who = t.url ? handledBy(role, t.url) : null; return <div className="ptable__long">{t.url && !who ? <Link href={t.url}>{t.title}</Link> : t.title}{t.priority === 1 && !t.done_at ? <> <Badge tone="hot">high</Badge></> : null}{about(t) ? <span className="pm ptable__sub">{about(t)}</span> : null}{who ? <span className="pm ptable__sub">{who} handles this.</span> : null}</div>; } },
    { head: 'Due', cell: (t) => due(t, now) },
    { head: 'Who', cell: (t) => t.assignee_name },
    { head: '', cell: (t) => t.done_at ? <Badge tone="ok">done</Badge> : <span className="pacts">{acts(t)}</span> }]} />;
}
