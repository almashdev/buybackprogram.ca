import { llmsTxt } from '@almash/kit/seo';
import { faqPage } from '@/features/home/content';
import { ORIGIN } from '@/lib/site-seo';
import { FIXED_PAGES, gatedPages } from '@/server/pages';
import { siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
// The same facts the pages show, for AI assistants.
export async function GET() {
  const [s, gated] = await Promise.all([siteFacts(), gatedPages()]);
  const txt = llmsTxt({ name: 'BuyBack Program', url: ORIGIN, summary: `BuyBack Program buys used phones, tablets and laptops in Canada. Sellers get an instant quote from a price table, mail the device in or drop it off, and are paid by ${s.payout_methods_text} after inspection.`,
    email: s.site_email || null, phone: s.site_phone || null, serviceArea: `${s.site_area}; by mail across Canada`,
    sections: [{ title: 'Pages', links: FIXED_PAGES.map((p) => ({ name: p.name, path: p.path, note: p.note })) },
      { title: 'Sell by device type', links: gated.filter((g) => /^\/sell-[a-z-]+$/.test(g.path)).map((g) => ({ name: g.path.slice(1).replace(/-/g, ' '), path: g.path })) },
      { title: 'Current offers by model', links: gated.filter((g) => g.path.startsWith('/worth/')).slice(0, 100).map((g) => ({ name: g.path.slice(7).replace(/-/g, ' '), path: g.path })) }],
    faq: faqPage(s) });
  return new Response(txt, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
