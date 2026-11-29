'use client';
import '@almash/kit/guide-me/guide-me.css';
import { GuideMe } from '@almash/kit/guide-me/coach';
import { FLOWS } from './flows';

// Guide me (0063, as the Almash site has it): in the staff menu for each role's workflows, and in the seller's account for
// theirs (the run is kept for the signed-in person by /api/guide-me).
const BASES = [''];
export function StaffGuide({ role }: { role: string }) {
  return <GuideMe flows={FLOWS} portal="staff" admin={role === 'admin'} functions={[role]} bases={BASES} buttonClass="pb pb--ghost" quietClass="pb pb--ghost" />;
}
export function SellerGuide() {
  return <GuideMe flows={FLOWS} portal="account" people="seller" bases={BASES} endpoint="/api/guide-me?as=seller" buttonClass="border border-navy text-navy font-semibold px-5 py-2.5 rounded-lg" quietClass="border border-navy text-navy font-semibold px-5 py-2.5 rounded-lg" />;
}
