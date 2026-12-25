import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Page } from '@/components/Chrome';
import { SelfTest, type SelfGrade } from '@/features/device-test/SelfTest';
import type { TestItem } from '@/features/device-test/widgets';
import { rpc } from '@/server/db';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Test your phone | BuyBack Program', robots: { index: false, follow: false }, referrer: 'no-referrer' };
interface Got { status: string; model_name: string; items: TestItem[]; results: Record<string, { outcome: string; choice: string | null }>; grade: SelfGrade | null }
// The seller's self-test, opened on the phone being sold from the QR code on the sale page. The link opens this one
// test and shows the model only: no name, no price and no way back to the sale.
export default async function TestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{32}$/.test(token)) notFound();
  const t = await rpc<Got | null>('self_test_get', { p_token: token });
  if (!t || t.status === 'replaced') notFound();
  return <Page offers={false} title={`Test this ${t.model_name}`} trail={[['Home', '/'], ['Test your phone']]}><div className="max-w-[640px]"><SelfTest token={token} modelName={t.model_name} items={t.items} initial={t.results} finished={t.status === 'done' ? t.grade : null} /></div></Page>;
}
