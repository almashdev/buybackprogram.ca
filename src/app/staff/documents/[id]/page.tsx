import Link from 'next/link';
import { notFound } from 'next/navigation';
import '@almash/kit/sign-docs/sign-docs.css';
import type { DocView } from '@almash/kit/sign-docs';
import { SignDoc } from '@almash/kit/sign-docs/Staff';
import { SIGN_WORDS } from '@/features/documents-to-sign/words';
import { Head } from '@/features/portal/ui';
import { ask, requireStaff } from '@/server/staff';
import { isRefusal } from '@/server/uploads';

export default async function Document({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireStaff(`/staff/documents/${id}`);
  const d = await ask<DocView>('staff_read', 'sign_doc', { id }).catch((e: unknown) => { if (isRefusal(e)) return null; throw e; });
  if (!d) notFound();
  return (
    <>
      <p className="mb-2"><Link className="underline" href="/staff/documents">Documents to sign</Link></p>
      <Head title={d.title} purpose={`${d.number}${d.by ? `, made by ${d.by}` : ''}`} />
      <SignDoc doc={d} words={SIGN_WORDS} />
    </>
  );
}
