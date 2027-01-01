import Link from 'next/link';
import { Head } from '@/features/portal/ui';

export const metadata = { title: 'Not found' };
// A record that is gone or a mistyped address inside the portal: the menu stays, and the way back is the first page.
export default function NotFound() { return (<><Head title="We could not find that" purpose="The record may be removed, or the address is mistyped." /><p className="mb-4 text-sm">Pick a page in the menu, or search for it by name or number.</p><Link className="inline-flex min-h-11 items-center rounded-lg bg-navy px-5 font-semibold text-white" href="/staff">Back to your first page</Link></>); }
