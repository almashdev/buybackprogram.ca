import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { catalogue } from '@/server/site';
import { ModelFinder } from '@/features/models/ModelFinder';
import { compareGroups } from '@/features/models/groups';

export const dynamic = 'force-dynamic';
export const metadata = pageMeta(SITE, { title: 'Sell, Trade In or Sell It Yourself?', path: '/compare', description: 'For each device we buy: what we pay today next to a trade-in or a private sale, with what each way asks of you. Our own prices and terms only.' }) as Metadata;
const trail = [['Home', '/'], ['Compare']] as const;
// The hub of the comparison pages: every model with a current price, both comparisons.
export default async function CompareHub() {
  const cat = await catalogue();
  return (
    <Page title="Sell it to us, trade it in or sell it yourself?" lead="Pick your model. Each page puts our price for it today next to the other ways to part with it." trail={trail}>
      <ModelFinder groups={compareGroups(cat)} />
      <p className="text-xs text-grey-text">BuyBack Program is not affiliated with any store, carrier or marketplace. We only state our own prices and terms.</p>
      <JsonLd trail={trail} path="/compare" />
    </Page>
  );
}
