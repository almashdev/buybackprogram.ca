import type { Metadata } from 'next';
import { Page } from '@/components/Chrome';
import { NewCall, NoTimes } from '@/features/calls/BookCall';
import { callPage } from '@/server/calls';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Book a call | BuyBack Program', description: 'Pick a day and a time, and a person from our team calls you about the devices your company wants to sell.', robots: { index: false, follow: true } };
// A business with many devices picks a time for a call with Sales. The times come from the hours Sales set.
export default async function BookACall() {
  const p = await callPage(null);
  return <Page offers={false} title="Book a call" lead={p?.slots.length ? `Pick a time and we call you. It takes about ${p.minutes} minutes.` : undefined} trail={[['Home', '/'], ['Business sales', '/business'], ['Book a call']]}><div className="max-w-[40rem]">{p?.slots.length ? <NewCall p={p} /> : <NoTimes />}</div></Page>;
}
