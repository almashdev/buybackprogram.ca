import type { Metadata } from 'next';
import { faq as faqLd, pageMeta, service } from '@almash/kit/seo';
import { VizBoard, VizFaq, type VizSection } from '@almash/kit/seo-viz';
import { JsonLd, Page } from '@/components/Chrome';
import { Estimator } from '@/features/home/Estimator';
import { howItWorks } from '@/features/home/content';
import { deviceGroups } from '@/features/models/groups';
import { ModelFinder } from '@/features/models/ModelFinder';
import { SITE } from '@/lib/site-seo';
import { catalogue, siteFacts } from '@/server/site';
import { BROKEN, brokenFaq, brokenGrade } from './broken';
import './viz';

export const brokenMetadata = (): Metadata => pageMeta(SITE, { title: BROKEN.title, description: BROKEN.description, path: BROKEN.path }) as Metadata;

export async function BrokenPage() {
  const [cat, s] = await Promise.all([catalogue(), siteFacts()]);
  const grade = brokenGrade(cat), qa = brokenFaq(s);
  const trail = [['Home', '/'], ['Devices we buy', '/devices'], ['Broken or cracked']] as const;
  const sections = [
    grade ? ({ id: 'grade', heading: 'What counts as broken or cracked', icon: 'check', paras: [grade.summary, ...grade.checklist], links: [{ href: '/devices#conditions', label: 'How we grade every condition' }] } as VizSection) : null,
    { id: 'how', heading: 'How to sell it', icon: 'route', paras: [], timeline: howItWorks(s).map((x, i) => ({ when: `Step ${i + 1}`, title: x.title, sub: x.text })) } as VizSection
  ].filter((x): x is VizSection => !!x);
  return (
    <Page title={BROKEN.h1} lead={BROKEN.lead} trail={trail}>
      <section aria-labelledby="quote" className="mb-12 max-w-[45rem]"><h2 id="quote" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-4">Get your quote</h2><Estimator cat={cat} dropoff={s.dropoff_enabled} phoneBox={s.phone_box_on} preset={{ type: '', model: '', condition: 'broken' }} /></section>
      <VizBoard sections={sections} />
      <ModelFinder groups={deviceGroups(cat)} />
      <VizFaq items={qa} title="Questions about selling a broken device" />
      <JsonLd trail={trail} path={BROKEN.path} nodes={[service(SITE, { name: 'Broken and cracked device buyback', path: BROKEN.path, serviceType: 'Used device buyback', areaServed: ['Canada'] }), faqLd(qa)]} />
    </Page>
  );
}
