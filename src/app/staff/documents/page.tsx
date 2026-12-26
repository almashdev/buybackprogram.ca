import Link from 'next/link';
import '@almash/kit/sign-docs/sign-docs.css';
import type { DocRow } from '@almash/kit/sign-docs';
import { SignDocsList } from '@almash/kit/sign-docs/SignDocsList';
import { SignDocUpload } from '@almash/kit/sign-docs/Staff';
import { SIGN_WORDS } from '@/features/documents-to-sign/words';
import { Card, Head } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';

// Documents to sign (REQ-112): upload any PDF, check the places the tool found, send it, and follow it until it is signed.
export default async function Documents({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireStaff('/staff/documents');
  const q = String((await searchParams).q ?? '').slice(0, 60), rows = await ask<DocRow[]>('staff_read', 'sign_docs', { q });
  return (
    <>
      <Head title="Documents to sign" purpose="Send any PDF to be signed: a form, a letter, a contract with a company. A sale is signed on its own page, not here." />
      <Card title="New document"><SignDocUpload words={SIGN_WORDS} /></Card>
      <form method="get" action="/staff/documents" className="my-4 flex flex-wrap items-end gap-2">
        <div className="grid gap-1"><label className="pl" htmlFor="sd-q">Search</label><input id="sd-q" type="search" name="q" defaultValue={q} maxLength={60} placeholder="Title, number, name or email" className="pi" /></div>
        <button className="pb">Show</button>{q ? <Link href="/staff/documents" className="inline-flex min-h-11 items-center">Clear</Link> : null}
      </form>
      {q && !rows.length ? <p className="my-4">No document fits that search.</p> : <SignDocsList rows={rows} words={SIGN_WORDS} />}
    </>
  );
}
