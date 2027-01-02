import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Page } from '@/components/Chrome';
import { LinkCall } from '@/features/calls/BookCall';
import { callPage } from '@/server/calls';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your call | BuyBack Program', robots: { index: false, follow: false } };
// The private link of a lead: book a call, see it, move it, cancel it.
export default async function YourCall({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await callPage(token);
  if (!p) notFound();
  const hi = p.first_name && p.first_name !== 'there' ? `${p.first_name}, ` : '';
  const title = p.call ? `${hi}your call is booked` : `${hi}pick a time for a call`;
  return <Page offers={false} title={title[0]!.toUpperCase() + title.slice(1)} trail={[['Home', '/'], ['Your call']]}><div className="max-w-[40rem]"><LinkCall token={token} p={p} /></div></Page>;
}
