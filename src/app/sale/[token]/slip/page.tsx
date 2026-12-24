import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Barcode, type SaleData } from '@/features/seller/SaleView';
import { PrintButton } from '@/features/portal/PrintButton';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Packing slip | BuyBack Program', robots: { index: false, follow: false } };
// The packing slip: goes in the box (or is shown at drop-off). Intake scans the code to receive the device.
export default async function Slip({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = /^[0-9a-f]{32,80}$/.test(token) ? await rpc<SaleData | null>('sale_public', { p_token: token }) : null;
  if (!s || !s.signed) notFound();
  return (
    <main className="max-w-[640px] mx-auto p-6 sm:p-8 text-navy">
      <h1 className="font-[var(--font-clash)] text-2xl font-bold mb-1">Packing slip</h1>
      <p className="text-grey-text mb-6">Put this page in the box with your device, or show it at drop-off.</p>
      <Barcode code={s.code} />
      <p className="font-mono text-3xl font-bold tracking-widest mt-2 mb-6">{s.code}</p>
      <dl className="grid grid-cols-[6rem_1fr] sm:grid-cols-[9rem_1fr] gap-y-2 text-sm"><dt className="text-grey-text">From</dt><dd>{s.signed.name}</dd>
        <dt className="text-grey-text">In the box</dt><dd>{s.devices.map((d) => [d.model_name, d.storage].filter(Boolean).join(', ')).join('; ')}</dd>
        <dt className="text-grey-text">Devices</dt><dd>{s.quantity}</dd></dl>
      <p className="text-sm text-grey-text mt-6">Checklist: signed out of your accounts, activation lock off, erased, SIM card out, padded well.</p>
      <p className="print:hidden flex flex-wrap items-center gap-x-6 gap-y-3 mt-8"><PrintButton className="bg-amber text-navy font-semibold px-6 py-3 rounded-lg" /><Link className="underline" href={`/sale/${token}`}>Back to your sale</Link></p>
    </main>
  );
}
