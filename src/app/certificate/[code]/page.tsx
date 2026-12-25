import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { certificateWords, checkCertificate } from '@/server/certificate';
import { allowed, clientKey } from '@/server/forms';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Check a data-wipe certificate | BuyBack Program', robots: { index: false, follow: false } };
// Anyone holding a data-wipe certificate checks its code here: genuine or not, which models, how and when they were erased.
export default async function Certificate({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const trail = [['Home', '/'], ['Check a certificate']] as const;
  if (!(await allowed('certificate', (await clientKey()).key, 60, '1 hour'))) return <Page offers={false} title="Too many checks" trail={trail}><p className="text-grey-text">Too many codes were checked from this connection. Try again in an hour.</p></Page>;
  const c = await checkCertificate(decodeURIComponent(code)), w = certificateWords(c);
  return (
    <Page offers={false} title={w.title} trail={trail}>
      <div className="max-w-[45rem] space-y-6" data-testid={c ? 'certificate-genuine' : 'certificate-unknown'}>
        <p className={`rounded-xl border-2 bg-card px-5 py-4 text-navy break-words ${c ? 'border-success' : 'border-destructive'}`}>{w.text}</p>
        {w.rows.length ? <ul className="divide-y divide-border rounded-xl border border-border bg-card">{w.rows.map((r, i) => <li key={i} className="px-5 py-3 text-sm"><span className="block font-semibold text-navy break-words">{r[0]}</span><span className="block text-grey-text">{r[1]}, {r[2]}</span></li>)}</ul> : null}
        <p className="text-sm text-grey-text">{w.note}</p>
        <p className="text-sm text-grey-text">Questions about a certificate? <Link className="underline" href="/contact">Write to us</Link>.</p>
      </div>
    </Page>
  );
}
