import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Wordmark } from '@/components/Chrome';
import { Paper } from '@/features/invoices/Paper';
import { PrintButton } from '@/features/portal/PrintButton';
import { invoiceByToken } from '@/server/invoices';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your invoice | BuyBack Program', robots: { index: false, follow: false }, referrer: 'no-referrer' };
/** One invoice, by its private link. No sign-in, and nothing else of the site: a buyer never sees the selling side here. */
export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, d = await invoiceByToken(token);
  if (!d) notFound();
  return (
    <div className="inv-page">
      <header className="inv-page__bar"><div className="inv-page__in"><Wordmark /></div></header>
      <main><div className="inv-page__in">
        <Paper doc={d} heading="h1" />
        <p className="inv-page__acts"><PrintButton className="bg-amber text-navy font-semibold px-6 py-3 rounded-lg" label="Print" /><a className="inline-flex items-center min-h-11" href={`/invoice/${token}/pdf`}>Download the PDF</a></p>
        <p className="text-sm text-grey-text mt-4">A question about this invoice? Reply to the email it came with.</p>
      </div></main>
    </div>
  );
}
