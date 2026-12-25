import { ActForm } from '@/features/portal/Act';
import { Todos, type Todo } from '@/features/portal/Todos';
import { Card, Head } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

export default async function TodosPage() {
  const me = await requireStaff('/staff/todos');
  const rows = await ask<Todo[]>('staff_read', 'todos_list');
  return (
    <>
      <Head title="To do" purpose="Tasks the system raised (overdue replies, missed calls, the weekly price review) and ones you add. Many close themselves when the work is done." />
      <Card title="Open and recently done">
        <Todos role={me.role} caption="To-dos" rows={rows} empty="Nothing to do." />
      </Card>
      <Card title="Add a to-do"><ActForm call="staff_do" name="todo_add" label="Add" done="Added."><label className="pl" htmlFor="t-title">Title</label><input id="t-title" name="title" className="pi" maxLength={200} /><label className="pl" htmlFor="t-due">Due</label><input id="t-due" name="due" type="date" className="pi" /></ActForm></Card>
    </>
  );
}
