import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { redirectIfRetired } from '@almash/kit/src/seo/removed-pages-next.ts';
import { retiredSlug } from '@/lib/seo/retired';
import '@almash/kit/seo-viz/viz.css';
import '@almash/kit/seo-viz/viz-standalone.css';
import '@/features/seo/viz.css';
import { VizBoard } from '@almash/kit/seo-viz';
import { breadcrumbs, graph, jsonLdScript, organization, pageMeta, website } from '@almash/kit/seo';
import { headers } from 'next/headers';
import { Wordmark } from '@/components/Chrome';
import { SITE } from '@/lib/site-seo';
import { catalogue, dollars } from '@/server/site';
import { shopList } from '@/server/shop';
import { ShopCard } from '@/features/shop/ShopCard';
import { buyPlaces } from '@/server/buy';
import { earned } from '@/server/earned';
import { buyBoard, checklist, grades, howItGoes } from '@/lib/seo/buy-blocks';
import { combos, indexable, parse, pathOf, stockFor, type Grade } from '@/lib/seo/buy';
import { placeBySlug, placeIndex, placeLabel, served, type Place } from '@/lib/seo/world';

// REQ-082: the buyers' pages. Own shell: the brand mark, the shop and the legal pages, nothing that names or links the selling side.
type Conditions = Awaited<ReturnType<typeof catalogue>>['conditions'];
const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 3).trimEnd()}...`);
const h2 = 'font-[var(--font-clash)] text-navy text-2xl font-semibold mb-3';
const chip = 'inline-flex px-4 py-2 rounded-full border border-border text-navy text-sm hover:border-amber';

async function load(parts: string[]) {
  const a = parse(parts); if (!a) notFound();
  const [cat, items] = await Promise.all([catalogue(), shopList()]);
  const models = new Map(cat.types.flatMap((t) => t.models.map((m) => [m.slug, m.name] as const)));
  const name = models.get(a.model); if (!name) notFound();
  const place = a.place ? placeBySlug(a.place) : null; if (a.place && !place) { redirectIfRetired(`/buy/${parts.join('/')}`, retiredSlug); notFound(); }
  const stock = stockFor(name, items, a.grade, [...models.values()]);
  const hasLocal = !!place && buyPlaces().some((p) => p.slug === place.slug);
  return { a, cat, items, models, name, place, stock, index: indexable(a, stock.length > 0, place, hasLocal) };
}
const label = (cat: { conditions: Array<{ id: string; label: string }> }, g: Grade | null) => (g ? cat.conditions.find((c) => c.id === g)?.label ?? g : null);
function words(name: string, grade: string | null, place: Place | null) {
  const core = `Buy a used ${name}${grade ? `, ${grade.toLowerCase()}` : ''}`;
  const title = [`${core}${place ? ` in ${place.name}` : ''}`, `Used ${name}${place ? ` in ${place.name}` : ''}`, core].find((t) => t.length <= 60 && t.length >= 20) ?? cut(core, 60);
  return { core, title };
}

export async function buyMetadata(parts: string[]): Promise<Metadata> {
  const a = parse(parts); if (!a) return { title: 'Page not found', robots: { index: false, follow: false } };
  const { cat, name, place, stock, index } = await load(parts); const w = words(name, label(cat, a.grade), place);
  const from = stock.length ? ` From ${dollars(Math.min(...stock.map((i) => i.price_cents)))}, graded and tested.` : ' Not in stock right now.';
  const where = place ? (served(place) ? ` Delivered to ${placeLabel(place)}.` : ` Delivery to ${place.country} is coming soon.`) : '';
  const description = cut(`${w.core}${place ? ` in ${placeLabel(place)}` : ''}.${from}${where}`, 160);
  return pageMeta(SITE, { title: w.title, description: description.length < 70 ? `${description} Every device is checked by hand.` : description, path: pathOf(a), noindex: !index && !(await earned.has(pathOf(a))) }) as Metadata;
}

function BuyShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="bg-navy px-6 py-4"><div className="max-w-[68.75rem] mx-auto flex items-center justify-between"><Link href="/buy"><Wordmark /></Link><Link className="text-white/80 hover:text-amber text-sm p-2 -m-2" href="/shop">Shop</Link></div></header>
      <main>{children}</main>
      <footer className="bg-navy px-6 py-8"><ul className="max-w-[68.75rem] mx-auto flex flex-wrap gap-x-6 gap-y-2 text-sm"><li><Link className="text-white/60 hover:text-amber" href="/shop">Shop</Link></li><li><Link className="text-white/60 hover:text-amber" href="/privacy">Privacy policy</Link></li><li><Link className="text-white/60 hover:text-amber" href="/terms">Terms of use</Link></li><li><Link className="text-white/60 hover:text-amber" href="/contact">Contact</Link></li></ul></footer>
    </>
  );
}
async function Ld({ trail, path }: { trail: Array<readonly [string, string?]>; path: string }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const g = graph([organization(SITE, { description: 'Used phones, tablets and laptops, graded and tested.' }), website(SITE), breadcrumbs(SITE, trail, path)]);
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLdScript(g) }} />;
}

export async function BuyPage({ parts }: { parts: string[] }) {
  const { a, cat, items, models, name, place, stock } = await load(parts);
  const g = label(cat, a.grade); const w = words(name, g, place); const path = pathOf(a);
  const idx = placeIndex(); const near = place ? idx.nearby(place, 8) : []; const ok = place ? served(place) : true;
  const ref = (p: Place) => ({ slug: p.slug, name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, parent: null });
  const others = combos(models, items).filter((c) => !c.grade && c.model !== a.model).map((c) => ({ href: `/buy/${c.model}${a.place ? `/in/${a.place}` : ''}`, label: models.get(c.model)! }));
  const full = items.filter((i) => stock.some((x) => x.number === i.number));
  const board = buyBoard({ name, stock, gradeLabel: (id) => label(cat, id as Grade) ?? id, conditions: cat.conditions, others }, place ? ref(place) : null, near.map(ref));
  const tail: string[] = [...(g ? [g] : []), ...(place ? [place.name] : [])];
  const trail: Array<readonly [string, string?]> = [['Home', '/'], ['Used devices', '/buy'], tail.length ? [name, `/buy/${a.model}`] : [name], ...tail.map((t, k) => (k === tail.length - 1 ? [t] as const : [t, `/buy/${a.model}/${a.grade}`] as const))];
  return (
    <BuyShell>
      <section className="bg-navy px-6 pb-12 pt-6"><div className="max-w-[68.75rem] mx-auto"><h1 className="font-[var(--font-clash)] text-white text-[clamp(2rem,4vw,3rem)] leading-tight font-semibold">{w.title}</h1>
        <p className="text-white/70 text-lg mt-3 max-w-2xl">{stock.length ? `${stock.length} in stock, from ${dollars(Math.min(...stock.map((i) => i.price_cents)))}. Each device is graded and tested before it is listed.` : `We add devices as they pass inspection, each one graded and tested.`}{place && !ok ? ` Delivery to ${place.country} is coming soon.` : ''}</p></div></section>
      <div className="max-w-[71.75rem] mx-auto px-6 py-12">
        {stock.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mb-12">{full.slice(0, 12).map((i) => <li key={i.number}><ShopCard item={i} /></li>)}</ul>
          : <p className="rounded-lg border border-amber bg-amber/5 p-5 text-navy mb-10">None in stock right now. <Link className="underline" href="/shop">See the shop</Link> for what is.</p>}
        <VizBoard sections={board.sections} />
        {board.sources.length ? <p className="text-grey-text text-xs mb-12 max-w-[47.5rem]">Sources: {board.sources.map((x) => x.name).join('; ')}.</p> : null}
        {a.grade || a.place ? <nav aria-label="More" className="border-t border-border pt-8"><h2 className={h2}>More {name}</h2><ul className="flex flex-wrap gap-3">
          {a.grade || a.place ? <li><Link className={chip} href={`/buy/${a.model}`}>All {name}</Link></li> : null}
          {near.map((q) => <li key={q.slug}><Link className={chip} href={`/buy/${a.model}${a.grade ? `/${a.grade}` : ''}/in/${q.slug}`}>{name} in {q.name}</Link></li>)}
        </ul></nav> : null}
      </div>
      <Ld trail={trail} path={path} />
    </BuyShell>
  );
}

const hubBoard = (conditions: Conditions) => [howItGoes(), checklist(), grades({ name: '', stock: [], gradeLabel: (id) => id, conditions, others: [] })].filter((s) => s !== null);
/** /buy: every model in stock now. */
export async function BuyHub() {
  const [cat, items] = await Promise.all([catalogue(), shopList()]);
  const models = new Map(cat.types.flatMap((t) => t.models.map((m) => [m.slug, m.name] as const)));
  const list = combos(models, items).filter((c) => !c.grade);
  return (
    <BuyShell>
      <section className="bg-navy px-6 pb-12 pt-6"><div className="max-w-[68.75rem] mx-auto"><h1 className="font-[var(--font-clash)] text-white text-[clamp(2rem,4vw,3rem)] leading-tight font-semibold">Used phones, tablets and laptops in stock</h1><p className="text-white/70 text-lg mt-3 max-w-2xl">Every device is graded and tested before it is listed.</p></div></section>
      <div className="max-w-[71.75rem] mx-auto px-6 py-12">{list.length ? <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-12">{list.map((c) => { const name = models.get(c.model)!, of = stockFor(name, items, null, [...models.values()]); return <li key={c.model}><Link className="flex items-center justify-between gap-3 h-full rounded-lg border border-border bg-card px-4 py-3 hover:border-amber" href={`/buy/${c.model}`}><span className="min-w-0"><span className="block font-semibold text-navy">{name}</span><span className="block text-sm text-grey-text">{of.length} in stock</span></span><span className="shrink-0 text-navy font-semibold">from {dollars(Math.min(...of.map((i) => i.price_cents)))}</span></Link></li>; })}</ul>
        : <p className="rounded-lg border border-amber bg-amber/5 p-5 text-navy mb-10">Nothing is in stock right now. We add devices as they pass inspection. <Link className="underline" href="/shop">See the shop</Link>.</p>}
        <VizBoard sections={hubBoard(cat.conditions)} /></div>
      <Ld trail={[['Home', '/'], ['Used devices']]} path="/buy" />
    </BuyShell>
  );
}
export const buyHubMetadata = (): Metadata => pageMeta(SITE, { title: 'Used phones, tablets and laptops in stock', description: 'Used phones, tablets and laptops, each one graded and tested before it is listed. See what is in stock now and what it costs.', path: '/buy' }) as Metadata;
