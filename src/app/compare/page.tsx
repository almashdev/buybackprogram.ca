import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { catalogue, siteFacts } from '@/server/site';
import { WAYS_HEAD, WAYS_TITLE, ways } from '@/features/seo/ways';
import { ModelFinder } from '@/features/models/ModelFinder';
import { compareGroups } from '@/features/models/groups';

export const dynamic = 'force-dynamic';
export const metadata = pageMeta(SITE, { title: 'Where to Sell Your Phone in Canada: 3 Ways', path: '/compare', description: 'Sell your phone, tablet or laptop to us by mail, trade it in or sell it yourself: what each way asks of you, and what we pay today for your model.' }) as Metadata;
const trail = [['Home', '/'], ['Compare']] as const;
// The hub of the comparison pages: every model with a current price, both comparisons.
export default async function CompareHub() {
  const [cat, s] = await Promise.all([catalogue(), siteFacts()]);
  return (
    <Page title={WAYS_TITLE} lead="Pick your model. Each page puts our price for it today next to the other ways to part with it." trail={trail}>
      <section aria-labelledby="ways" className="mb-12 max-w-[56.25rem]"><h2 id="ways" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Three ways, side by side</h2>
        <table aria-labelledby="ways" className="w-full text-sm border border-border max-sm:block">
          <thead className="bg-secondary max-sm:hidden"><tr>{WAYS_HEAD.map((h) => (h ? <th key={h} scope="col" className="text-left p-3 text-navy">{h}</th> : <td key="blank" className="p-3" />))}</tr></thead>
          <tbody className="max-sm:block">{ways(s).map(([k, ...cells]) => <tr key={k} className="border-t border-border max-sm:block max-sm:py-2"><th scope="row" className="text-left p-3 text-navy font-semibold align-top max-sm:block max-sm:text-base max-sm:pb-0">{k}</th>
            {cells.map((c, i) => <td key={WAYS_HEAD[i + 1]} className={`p-3 align-top max-sm:block max-sm:py-1 ${i ? 'text-grey-text' : ''}`}><span className="sm:hidden block font-medium text-navy">{WAYS_HEAD[i + 1]}</span>{c}</td>)}</tr>)}</tbody></table></section>
      <ModelFinder groups={compareGroups(cat)} />
      <p className="text-xs text-grey-text">BuyBack Program is not affiliated with any store, carrier or marketplace. We only state our own prices and terms.</p>
      <JsonLd trail={trail} path="/compare" />
    </Page>
  );
}
