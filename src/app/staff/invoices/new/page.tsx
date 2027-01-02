import { redirect } from 'next/navigation';
import type { Form } from '@/features/invoices/doc';
import { Editor } from '@/features/invoices/Editor';
import { Head } from '@/features/portal/ui';
import { isoDay } from '@almash/kit/time';
import { ask, requireStaff } from '@/server/staff';

// A new invoice; ?party=<a lead or a partner> fills in who it is for.
export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ party?: string }> }) {
  const me = await requireStaff('/staff/invoices/new');
  if (me.role !== 'admin' && me.role !== 'finance') redirect('/staff/invoices');
  const party = (await searchParams).party ?? '';
  const form = await ask<Form>('staff_read', 'invoice_form', /^[0-9a-f-]{36}$/.test(party) ? { party } : {});
  return <><Head title="New invoice" purpose="Save it first. You check it and send it on the next page." /><Editor form={form} today={isoDay()} /></>;
}
