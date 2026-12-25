import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { render } from '@almash/kit/guides';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { RUN_BY } from '@/lib/company';
import { SITE } from '@/lib/site-seo';
import { publicRead, rpc } from '@/server/db';
import { longDate } from '@/server/site';

// Legal texts are managed in the database (versions, an Admin approves). A draft is shown marked as a draft.
interface Legal { code: string; version: number; title: string; body_md: string; status: string; updated_at: string }
const DESC: Record<string, string> = { privacy: 'What BuyBack Program collects when you ask for a quote or sell a device, why, who sees it, how long it is kept and the choices you have.', terms: 'The terms for using buybackprogram.ca and asking for a quote: how quotes and offers work, what you confirm when you sell, and how to contact us.' };
const get = (code: string) => publicRead(`legal:${code}`, () => rpc<Legal | null>('public_legal', { p_code: code }));
export const legalMetadata = (code: 'privacy' | 'terms'): Metadata => pageMeta(SITE, { title: code === 'privacy' ? 'Privacy Policy | BuyBack Program' : 'Terms of Use | BuyBack Program', rawTitle: true, path: `/${code}`, description: DESC[code]! }) as Metadata;
export async function LegalPage({ code }: { code: 'privacy' | 'terms' }) {
  const t = await get(code);
  if (!t) notFound();
  const trail = [['Home', '/'], [t.title]] as const;
  return (
    <Page title={t.title} lead={`Version ${t.version}, ${longDate(t.updated_at)}.`} trail={trail}>
      <p className="max-w-[47.5rem] text-navy mb-8">{RUN_BY}</p>
      <div className="legal max-w-[47.5rem]" dangerouslySetInnerHTML={{ __html: render(t.body_md).html }} />
      <JsonLd trail={trail} path={`/${code}`} />
    </Page>
  );
}
