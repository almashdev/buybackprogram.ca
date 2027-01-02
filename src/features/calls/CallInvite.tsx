import Link from 'next/link';
import { callsOpen } from '@/server/calls';

/** The way to a call from the business pages. Shown only while there is a time to pick. */
export async function CallInvite() {
  return (await callsOpen()) ? <p className="text-navy text-sm mb-5" data-testid="call-invite">Many devices, or questions first? <Link className="underline font-semibold" href="/book-a-call">Book a call with our team</Link>.</p> : null;
}
