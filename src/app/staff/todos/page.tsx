import Link from 'next/link';
import { ActForm } from '@/features/portal/Act';
import { Badge, Card, Head, Table } from '@/features/portal/ui';
import { ask } from '@/server/staff';

interface Todo { id: string; title: string; detail: string | null; due: string | null; priority: number; done_at: string | null; snoozed_until: string | null; url: string | null; assignee_name: string | null }
export default async function Todos() {
  const rows = await ask<Todo[]>('staff_read', 'todos_list');
  return (
    <>
      <Head title="To do" purpose="Tasks the system raised (overdue replies, missed calls, the weekly price review) and ones you add. Many close themselves when the work is done." />
      <Card title="Open and recently done">
        <Table caption="To-dos" rows={rows} empty="Nothing to do." cols={[{ head: 'Task', cell: (t) => t.url ? <Link href={t.url}>{t.title}</Link> : t.title }, { head: 'Detail', cell: (t) => t.detail ?? '' }, { head: 'Due', cell: (t) => t.due ?? '' },
          { head: 'Priority', cell: (t) => t.priority === 1 ? <Badge tone="hot">high</Badge> : t.priority === 3 ? 'low' : 'normal' }, { head: 'Who', cell: (t) => t.assignee_name ?? '' },
          { head: 'State', cell: (t) => t.done_at ? <Badge tone="ok">done</Badge> : <span style={{ display: 'flex', gap: '.4rem' }}><ActForm call="staff_do" name="todo_close" hidden={{ id: t.id }} label="Done" inline /><ActForm call="staff_do" name="todo_snooze" hidden={{ id: t.id, 'n:days': '1' }} label="Tomorrow" inline /></span> }]} />
      </Card>
      <Card title="Add a to-do"><ActForm call="staff_do" name="todo_add" label="Add" done="Added."><label className="pl" htmlFor="t-title">Title</label><input id="t-title" name="title" className="pi" maxLength={200} /><label className="pl" htmlFor="t-due">Due</label><input id="t-due" name="due" type="date" className="pi" /></ActForm></Card>
    </>
  );
}
