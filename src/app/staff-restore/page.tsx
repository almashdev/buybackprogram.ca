import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { SignOutForm } from '@/features/uploads/Tray';
import { readSession } from '@/server/staff';
import { rpc } from '@/server/db';
import '../portal.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your portal access | BuyBack Program', robots: { index: false, follow: false } };

// A staff account paused after days without the portal (release 5). The person sees only this page: one button asks an
// Admin for access back; the Admin restores it on Admin > Staff access, and the person gets "Your access is back".
async function ask() {
  'use server';
  const s = await readSession();
  if (!s) redirect('/sso/start?next=/staff-restore');
  await rpc('staff_restore_request', { p_staff: s.id });
  revalidatePath('/staff-restore');
}

export default async function StaffRestore() {
  const s = await readSession();
  if (!s) redirect('/sso/start?next=/staff-restore');
  if (!s.suspended) redirect('/staff');
  const r = await rpc<{ requested_at?: string }>('staff_restore_request_state', { p_staff: s.id }).catch(() => ({} as { requested_at?: string }));
  return (
    <main className="portal" style={{ display: 'block', minHeight: '100dvh', padding: '3rem 1rem' }}>
      <div className="pc" style={{ maxWidth: '34rem', margin: '0 auto' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '.75rem' }}>You no longer have access</h1>
        <p className="pm" style={{ marginBottom: '1rem' }}>Your portal access was paused because it was not used for several days in a row. Ask for it back and an Admin will restore it. You will get an email the moment it is back.</p>
        {r.requested_at ? <p className="pg pg--ok" role="status">Asked. An Admin has been told.</p> : null}
        <form action={ask} style={{ marginTop: '1rem' }}><button className="pb pb--primary">Click here to restore it</button></form>
        <SignOutForm sides={['staff']} action="/sso/logout" style={{ marginTop: '1rem' }}><button className="pb">Sign out</button></SignOutForm>
      </div>
    </main>
  );
}
