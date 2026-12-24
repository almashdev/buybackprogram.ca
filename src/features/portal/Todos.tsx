import Link from 'next/link';
import { shortDay } from '@/lib/dates';
import { ActForm } from './Act';
import { Badge, Table } from './ui';

export interface Todo { id: string; title: string; about?: string | null; detail: string | null; due: string | null; priority: number; done_at: string | null; url: string | null; assignee_name: string | null }
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
/** The to-do list, on Today and on its own page: what, who it is about, when, and done or tomorrow in one press. */
export function Todos({ rows, empty, caption }: { rows: Todo[]; empty: string; caption: string }) {
  const now = today();
  return <Table caption={caption} rows={rows} empty={empty} cols={[
    { head: 'Task', cell: (t) => <>{t.url ? <Link href={t.url}>{t.title}</Link> : t.title}{t.priority === 1 && !t.done_at ? <> <Badge tone="hot">high</Badge></> : null}{t.about || t.detail ? <span className="pm ptable__sub">{[t.about, t.detail].filter(Boolean).join('. ')}</span> : null}</> },
    { head: 'Due', cell: (t) => t.due ? t.due.slice(0, 10) === now ? 'Today' : <>{shortDay(t.due)}{t.due.slice(0, 10) < now && !t.done_at ? <> <Badge tone="bad">late</Badge></> : null}</> : null },
    { head: 'Who', cell: (t) => t.assignee_name },
    { head: '', cell: (t) => t.done_at ? <Badge tone="ok">done</Badge> : <span className="pacts"><ActForm call="staff_do" name="todo_close" hidden={{ id: t.id }} label="Done" inline /><ActForm call="staff_do" name="todo_snooze" hidden={{ id: t.id, 'n:days': '1' }} label="Tomorrow" inline /></span> }]} />;
}
