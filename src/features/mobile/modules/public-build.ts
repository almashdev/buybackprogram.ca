import 'server-only';
import { env } from '@/lib/env';
import { COMPANY, RUN_BY } from '@/lib/company';
import { ITEMS_TITLE, pageCards } from '@/features/staff-pages/model';
import { pageRoute } from '@/server/page-host';
import { livePages, photoPath, staffPage } from '@/server/staff-pages';
import { publicRead, rpc } from '@/server/db';
import { catalogue, dollars, longDate, phoneDisplay, siteFacts, type SiteFacts } from '@/server/site';
import { posts, post } from '@/server/blog';
import { publishedNotes, publishedNote } from '@/server/notes';
import { howtos, howto, comparePage } from '@/server/howto';
import { certificateWords, checkCertificate } from '@/server/certificate';
import { eventsList } from '@/server/events';
import { kindLine } from '@almash/kit/by-category';
import { PICK_LEAD, PICK_TITLE, PICK_WORDS, pickedText } from '@/features/shop/pick';
import { shopItem, shopKinds, shopList, shopPath, shopPick, type ShopItem } from '@/server/shop';
import { an, businessBenefits, faqPage, faqs, howItWorks, whyUs } from '@/features/home/content';
import { compareGroups, deviceGroups, frGroups } from '@/features/models/groups';
import { FR, FR_FAQ, FR_COND, frDate, frMoney } from '@/features/i18n/fr';
import { BROKEN, brokenFaq, brokenGrade, brokenGroups } from '@/features/seo/broken';
import { WAYS_HEAD, WAYS_TITLE, ways } from '@/features/seo/ways';
import { DEVICES_TITLE, OFFERS_TITLE, deviceLinks, offerList } from '@/features/offers/offers';
import { seoPage } from '@/features/seo/data';
import { shopPhoto } from '@/lib/seo/buy';
import type { Block, PageDoc } from '../doc';
import { classify, contactLinks, eyebrow, htmlBlocks, leadForm, mdBlocks, page, type PageAnswer, type Route } from './public-doc';
import { buildFamily, priceWatchAny } from './public-build-seo';
import { buyHub, newsBlock } from './public-buy';

// REQ-094: the public pages of the site as docs for the native app. Each builder reads what the site page reads (same functions, same
// settings), so the words match. A page the site answers with a 404 is null here; a page the site redirects is { redirect }.
export const origin = () => env.appUrl;
const faqItems = (qa: Array<{ question: string; answer: string }>) => qa.map((f) => ({ q: f.question, a: f.answer }));
const contact = (s: SiteFacts): Block[] => { const l = contactLinks(s, phoneDisplay); return l.length ? [{ t: 'links', items: l }] : []; };
const H = (label: string, heading: string): Block => ({ t: 'h2', text: eyebrow(label, heading) });

async function home(): Promise<PageDoc> {
  const [s, cat, sample] = await Promise.all([siteFacts(), catalogue(), rpc<{ status: string; top_price_cents: number | null; model: { name: string; slug: string } | null }>('seo_page', { p_family: 'worth', p_term: 'iphone-15-pro', p_place: null }).catch(() => null)]);
  const stats = [s.stats_devices_bought > 0 ? { label: 'Devices bought', value: s.stats_devices_bought.toLocaleString('en-CA') } : null, s.stats_sellers_paid > 0 ? { label: 'Sellers paid', value: s.stats_sellers_paid.toLocaleString('en-CA') } : null, { label: 'Quote held', value: `${s.quote_valid_days} days` }].filter((x): x is { label: string; value: string } => !!x);
  const b: Block[] = [
    { t: 'note', kind: 'ok', text: `${s.site_area} and by mail across Canada` },
    { t: 'hero', title: 'Sell your phone.\nGet paid fast.', lead: 'Fast, fair offers on used iPhones, Android phones, iPads and MacBooks. Mail it in or drop it off. No listings, no waiting.', image: 'bb:devices', alt: 'A phone showing the three steps: get a quote, mail it or drop it off, get paid', cta: { label: 'Get a quote', to: '#estimator' }, cta2: { label: 'Selling for a business?', to: '#form-bulk' } },
    { t: 'stat', items: stats },
    ...(sample?.status === 'ok' && sample.top_price_cents && sample.model ? [{ t: 'cards', items: [{ title: sample.model.name, text: 'Current offer from our price table', badge: `up to ${dollars(sample.top_price_cents)}`, to: `/worth/${sample.model.slug}` }] } as Block] : []),
    H('Instant quote', 'What is your device worth?'), { t: 'p', text: 'Enter your device details and see a real quote in seconds. No commitment.' }, { t: 'estimator' },
    { t: 'links', items: [...cat.types.map((t) => ({ label: t.plural, to: `/sell-${t.id}` })), { label: 'Damaged devices', to: '/sell-broken' }, { label: 'Bulk and business', to: '/business' }] },
    H('How it works', 'Simple. Fast. Done.'), { t: 'steps', items: howItWorks(s) },
    H('Get an offer', 'Send us your device details'), { t: 'p', text: `Prefer to skip the estimator? Tell us what you have and a person replies ${s.reply_time_text}.` }, leadForm('sell', { dropoff: s.dropoff_enabled }),
    { t: 'h2', text: 'What to expect' }, { t: 'list', items: [`Reply ${s.reply_time_text}`, `Paid by ${s.payout_methods_text}`, `${s.site_area}, or mail it from anywhere in Canada`] }, ...contact(s),
    H('Business sales', 'Selling devices for a business?'), { t: 'p', text: 'One quote, one collection and one payment for your whole fleet of phones, tablets or laptops.' }, { t: 'list', items: businessBenefits(s) },
    { t: 'links', items: [{ label: 'More about selling devices for a business', to: '/business' }] }, leadForm('bulk'),
    H('Why BuyBack Program', 'The fast way to sell your device'), { t: 'p', text: 'No listings. No strangers. No waiting weeks for a buyer.' }, { t: 'cards', items: whyUs(s) },
    H('FAQ', 'Common questions'), { t: 'faq', items: faqItems(faqs(s)) },
    { t: 'cta', label: 'Get a quote', to: '#estimator', text: 'Turn your old device into money. Fast offers. Fast payment. No listings, no hassle.' },
    H('Contact', 'Talk to us'), { t: 'list', items: [...(s.site_email ? [`Email: ${s.site_email}`] : []), ...(s.site_phone ? [`Phone: ${phoneDisplay(s.site_phone)}`] : []), s.site_area] }, ...contact(s), leadForm('contact')
  ];
  return { path: '/', title: 'Sell Your Phone, Tablet or Laptop | BuyBack Program', description: 'Get an instant quote for your used iPhone, Android phone, iPad or MacBook.', blocks: b };
}

async function about(): Promise<PageDoc> {
  const s = await siteFacts();
  return page('/about', 'About BuyBack Program', 'We buy used phones, tablets and laptops for a fair price, so they get a second life instead of a drawer.', [['Home', '/'], ['About']], [
    { t: 'h2', text: 'What we do' }, { t: 'p', text: `BuyBack Program buys iPhones, Samsung Galaxy and Google Pixel phones, iPads and MacBooks, in any condition. You see a real quote in seconds from our price table, which we review every week against current resale values. Then you ship your device with a prepaid label${s.dropoff_enabled ? ' or drop it off' : ''}, we inspect it and you get paid by ${s.payout_methods_text}, ${s.payout_time_text}.` },
    { t: 'h2', text: 'Where we work' }, { t: 'p', text: `${s.site_area} gets local service. Anywhere else in Canada, you mail your device in with a prepaid label and follow every step online.` },
    { t: 'h2', text: 'How we treat your device and your data' }, { t: 'p', text: 'Every device is checked by a person, and every device is wiped before it is resold. You get a bill of sale for every device you sell. If the condition differs from what you chose, we send a new offer before anything changes, and you can have the device back at no cost.' },
    { t: 'h2', text: 'For businesses' }, { t: 'p', text: 'Offices, schools, clinics and retailers sell their old devices to us in bulk: one offer for the lot, collection arranged, one payment and one statement.' }, { t: 'links', items: [{ label: 'Selling for a business', to: '/business' }] },
    { t: 'h2', text: 'Who we are' }, { t: 'p', text: `BuyBack Program is part of ${COMPANY.name}, a ${COMPANY.city} company. Questions? Read the FAQ or contact us.` }, { t: 'links', items: [{ label: 'FAQ', to: '/faq' }, { label: 'Contact us', to: '/contact' }] }]);
}

async function faq(): Promise<PageDoc> {
  const s = await siteFacts();
  return page('/faq', 'Questions and answers', 'Quotes, offers, inspection, payment and what we buy, in plain words.', [['Home', '/'], ['FAQ']], [{ t: 'faq', items: faqItems(faqPage(s)) }, { t: 'p', text: 'Still unsure? Ask us, see the devices we buy or get a quote now.' }, { t: 'links', items: [{ label: 'Ask us', to: '/contact' }, { label: 'The devices we buy', to: '/devices' }, { label: 'Get a quote now', to: '/' }] }]);
}

async function how(): Promise<PageDoc> {
  const s = await siteFacts();
  return page('/how-it-works', 'How selling your device works', 'Four steps, from a quote in seconds to money in your account.', [['Home', '/'], ['How it works']], [
    { t: 'steps', items: howItWorks(s) }, { t: 'h2', text: 'What happens after we get your device' }, { t: 'p', text: 'A person checks the device against the condition you chose and tests it, then we wipe it. If it matches, the offer stands. If it differs, we send a new offer before anything changes, and you can have the device back at no cost.' },
    { t: 'h2', text: 'Selling many devices' }, { t: 'p', text: 'Offices, schools and shops get one offer for the lot, collection and one payment with a statement.' },
    { t: 'links', items: [{ label: 'Selling for a business', to: '/business' }, { label: 'Get an instant quote', to: '/' }, { label: 'The devices we buy', to: '/devices' }, { label: 'Questions and answers', to: '/faq' }] }]);
}

async function contactPage(): Promise<PageDoc> {
  const [s, people] = await Promise.all([siteFacts(), livePages().catch(() => [])]);
  return page('/contact', 'Contact us', `Send us a message and we reply ${s.reply_time_text} during business hours.`, [['Home', '/'], ['Contact']], [
    ...contact(s), { t: 'p', text: `Selling ${s.bulk_threshold} or more devices? Use the business form for one bulk offer. Many answers are in the FAQ.` }, { t: 'links', items: [{ label: 'Business form', to: '/business' }, { label: 'FAQ', to: '/faq' }] }, leadForm('contact'),
    ...(people.length ? [{ t: 'h2', text: 'Write to one of us' } as Block, { t: 'cards', items: people.map((x) => ({ title: x.name, text: x.headline ?? undefined, to: `/p/${x.handle}` })) } as Block] : [])]);
}

type Legal = { code: string; version: number; title: string; body_md: string; updated_at: string };
async function legal(code: 'terms' | 'privacy'): Promise<PageDoc | null> {
  const t = await publicRead(`legal:${code}`, () => rpc<Legal | null>('public_legal', { p_code: code }));
  return t ? page(`/${code}`, t.title, `Version ${t.version}, ${longDate(t.updated_at)}.`, [['Home', '/'], [t.title]], [{ t: 'p', text: RUN_BY }, ...mdBlocks(t.body_md, origin())]) : null;
}

async function cancellation(): Promise<PageDoc> {
  const s = await siteFacts();
  return page('/cancellation', 'Cancel a sale or decline an offer', 'You are never charged by BuyBack Program, and you can say no at every step.', [['Home', '/'], ['Cancel a sale']], [
    { t: 'h2', text: 'A quote' }, { t: 'p', text: `A quote from the estimator is not an offer and commits you to nothing. It is held for ${s.quote_valid_days} days, then it ends by itself.` },
    { t: 'h2', text: 'An offer' }, { t: 'p', text: `You can decline an offer from its page before you accept it. Once you accept, press I changed my mind on your sale page, or tell us at ${s.site_email || 'our contact page'} before you send the device, and the sale is cancelled.` },
    { t: 'h2', text: 'A final offer' }, { t: 'p', text: 'If the inspected condition differs from your answers, we send a revised offer. You can accept it, or decline it and have the device returned to you at no cost.' },
    { t: 'h2', text: 'Getting your device back' }, { t: 'p', text: 'A declined device is sent back to you with tracking, at our cost. The return steps and the days it takes are shown on your sale page.' },
    { t: 'h2', text: 'More' }, { t: 'p', text: 'This page sums up the terms of use. If the two ever differ, the terms apply.' }, { t: 'links', items: [{ label: 'Terms of use', to: '/terms' }, { label: 'Contact us', to: '/contact' }] }]);
}

/** A Sales person's page (0110): who they are, the devices they buy with today's prices, and a form that reaches them. */
async function person(handle: string): Promise<PageDoc | null> {
  const [p, cat, route] = await Promise.all([staffPage(handle), catalogue(), pageRoute(null, handle)]); if (!p) return null;
  const items = pageCards(cat, p.items), photo = photoPath(p);
  return { ...page(`/p/${p.handle}`, p.name, p.headline ?? undefined, [['Home', '/'], ['Contact', '/contact'], [p.name]], [
    ...(photo ? [{ t: 'image', url: `${origin()}${photo}`, alt: p.name, face: true } as Block] : []), ...(p.bio ?? '').split(/\n+/).filter((x) => x.trim()).map((text): Block => ({ t: 'p', text })),
    ...(items.length ? [{ t: 'h2', text: ITEMS_TITLE } as Block, { t: 'cards', items: items.map((x) => ({ title: x.title, text: x.note ?? undefined, to: x.href })) } as Block] : []),
    { ...leadForm('contact', { title: `Write to ${p.name}` }), done: `Your message is on its way.\n${p.name} will answer you.` }, ...(p.badge ? [{ t: 'p', text: 'Powered by BuyBack Program' } as Block] : [])]), ref: { handle: p.handle, days: route.ref_days } };
}

async function blog(): Promise<PageDoc> {
  const list = await posts();
  return page('/blog', 'BuyBack Program blog', 'Guides on selling used devices.', [['Home', '/'], ['Blog']], list.length
    ? [{ t: 'cards', items: list.map((p) => ({ title: p.title, text: p.excerpt, to: `/blog/${p.slug}`, badge: longDate(p.published_at), image: p.featured_image_url ?? undefined, alt: p.title })) }]
    : [{ t: 'p', text: 'No posts yet. See the devices we buy or get a quote.' }, { t: 'links', items: [{ label: 'The devices we buy', to: '/devices' }, { label: 'Get a quote', to: '/' }] }]);
}
async function blogPost(slug: string): Promise<PageDoc | null> {
  const p = await post(slug); if (!p) return null;
  return page(`/blog/${p.slug}`, p.title, p.excerpt, [['Home', '/'], ['Blog', '/blog'], [p.title]], htmlBlocks(p.content_html ?? '', origin()));
}
async function notes(): Promise<PageDoc> {
  const list = await publishedNotes();
  return page('/notes', 'Notes', 'Notes from the BuyBack Program team on selling used phones, tablets and laptops in Canada.', [['Home', '/'], ['Notes']], list.length
    ? [{ t: 'cards', items: [...list].sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt))).map((p) => ({ title: p.title, text: p.description, to: `/notes/${p.slug}`, badge: p.publishedAt ? longDate(p.publishedAt) : undefined })) }]
    : [{ t: 'p', text: 'No notes yet.' }]);
}
async function note(slug: string): Promise<PageDoc | null> {
  const p = await publishedNote(slug); if (!p) return null;
  return page(`/notes/${p.slug}`, p.title, p.description, [['Home', '/'], ['Notes', '/notes'], [p.title]], mdBlocks(p.bodyMd, origin()));
}
const FAMILY: Record<string, string> = { iphone: 'iPhone and iPad', ipad: 'iPad', mac: 'MacBook', android: 'Android', any: 'Every device' };
async function guides(): Promise<PageDoc> {
  const g = await howtos();
  return page('/guides', 'Get your device ready to sell', 'Short, tested steps. Most take less than fifteen minutes.', [['Home', '/'], ['Guides']], [
    { t: 'cards', items: g.map((x) => ({ title: x.title, text: x.summary, to: `/guides/${x.slug}`, badge: `${FAMILY[x.family] ?? x.family}, ${x.minutes} minutes` })) }, { t: 'p', text: 'Ready? Get your quote in a few seconds.' }, { t: 'links', items: [{ label: 'Get your quote', to: '/' }] }]);
}
async function guide(slug: string): Promise<PageDoc | null> {
  const g = await howto(slug); if (!g) return null;
  return page(`/guides/${g.slug}`, g.title, `${g.summary} About ${g.minutes} minutes.`, [['Home', '/'], ['Guides', '/guides'], [g.title]], [
    ...mdBlocks(g.body_md, origin()), { t: 'p', text: `Checked on ${longDate(g.updated_on)}. Menu names can change with a software update.` },
    ...(g.models.length ? [{ t: 'h2', text: 'Models this applies to' } as Block, { t: 'links', items: g.models.map((m) => ({ label: `What is my ${m.name} worth?`, to: `/worth/${m.slug}` })) } as Block] : []),
    ...(g.others.length ? [{ t: 'h2', text: 'More guides' } as Block, { t: 'links', items: g.others.map((o) => ({ label: o.title, to: `/guides/${o.slug}` })) } as Block] : []), { t: 'cta', label: 'Get my quote', to: '/' }]);
}

interface Role { id: string; title: string; summary?: string; location?: string; type?: string; apply_url: string }
const CENTRAL = 'https://almash.ca/careers';
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
async function roles(): Promise<Role[] | null> {
  const host = (process.env.CAREERS_FEED_URL ?? '').trim().replace(/\/$/, '') || 'https://almash.ca';
  const o = (() => { try { return new URL(host).origin; } catch { return 'https://almash.ca'; } })();
  try {
    const r = await fetch(`${o}/api/careers/roles?business=buyback`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const d = (await r.json()) as { roles?: unknown };
    if (!Array.isArray(d?.roles)) return null;
    return (d.roles as Array<Record<string, unknown>>).filter((x) => !!x && typeof x.id === 'string' && typeof x.title === 'string' && (x.business === undefined || x.business === 'buyback')).map((x) => {
      const a = str(x.apply_url); const ok = a ? (() => { try { const u = new URL(a, o); return u.origin === o || u.hostname === 'almash.ca' || u.hostname.endsWith('.almash.ca') ? u.href : null; } catch { return null; } })() : null;
      return { id: x.id as string, title: x.title as string, summary: str(x.summary), location: str(x.location), type: str(x.type), apply_url: ok ?? CENTRAL };
    });
  } catch { return null; }
}
async function careers(): Promise<PageDoc> {
  const list = await roles();
  const blocks: Block[] = list?.length
    ? list.flatMap((r): Block[] => [{ t: 'h2', text: r.title }, ...(r.location || r.type ? [{ t: 'p', text: [r.location, r.type].filter(Boolean).join(', ') } as Block] : []), ...(r.summary ? [{ t: 'p', text: r.summary } as Block] : []), { t: 'links', items: [{ label: `Apply for ${r.title}`, to: r.apply_url }] }])
    : [{ t: 'h2', text: list === null ? 'See our open roles on the careers page' : 'No open roles right now' }, { t: 'p', text: 'Open roles are listed on the central careers page, where you can also send a general application.' }, { t: 'links', items: [{ label: 'See the careers page', to: CENTRAL }] }];
  return page('/careers', 'Careers at BuyBack Program', 'Help people sell their devices the easy way.', [['Home', '/'], ['Careers']], blocks);
}

const time = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
async function events(): Promise<PageDoc> {
  const rows = await eventsList();
  return page('/events', 'Trade-in days and events', 'Meet us in person: bring your devices, get them checked and wiped, and get paid.', [['Home', '/'], ['Events']], rows.length
    ? [{ t: 'cards', items: rows.map((e) => ({ title: e.title, text: `${longDate(e.starts_at)}, ${e.place_name}, ${e.town}. ${e.summary}`, to: `/events/${e.slug}` })) }]
    : [{ t: 'p', text: 'No event is planned right now. You can sell any day: get a quote in seconds and ship your device with a free prepaid label.' }, { t: 'links', items: [{ label: 'Get a quote in seconds', to: '/' }] }]);
}
async function event(slug: string): Promise<PageDoc | null> {
  if (!/^[a-z0-9][a-z0-9-]{2,60}$/.test(slug)) return null;
  const e = await publicRead(`event:${slug}`, () => rpc<{ slug: string; title: string; summary: string; body: string; starts_at: string; ends_at: string; place_name: string; address: string; town: string; over: boolean } | null>('event_public', { p_slug: slug }));
  if (!e) return null;
  return page(`/events/${e.slug}`, e.title, e.summary, [['Home', '/'], ['Events', '/events'], [e.title]], [
    ...(e.over ? [{ t: 'note', kind: 'warn', text: 'This event has ended. See what is coming up, or get a quote online any day.' } as Block, { t: 'links', items: [{ label: 'What is coming up', to: '/events' }] } as Block] : []),
    { t: 'stat', items: [{ label: 'When', value: `${longDate(e.starts_at)}, ${time(e.starts_at)} to ${time(e.ends_at)}` }, { label: 'Where', value: `${e.place_name}, ${e.address}, ${e.town}` }] },
    ...(e.body ? e.body.split(/\n{2,}/).map((p): Block => ({ t: 'p', text: p })) : []),
    { t: 'p', text: 'Bring each device with its charger if you have it, signed out of iCloud or Google. We check it, wipe it and pay you by e-Transfer.' }, { t: 'cta', label: 'See what your device is worth', to: '/' }]);
}

async function devices(): Promise<PageDoc> {
  const cat = await catalogue();
  const b: Block[] = deviceGroups(cat).flatMap((g): Block[] => [{ t: 'h2', text: g.title }, { t: 'links', items: g.models.map((m) => ({ label: `${m.name}: ${m.note}`, to: m.href! })) }]);
  b.push({ t: 'h2', text: 'How we grade condition', id: 'conditions' }, ...cat.conditions.flatMap((c): Block[] => [{ t: 'p', text: `${c.label}: ${c.summary}` }, { t: 'list', items: c.checklist }]),
    { t: 'p', text: `We do not buy smartwatches or earbuds at the moment. Selling ${cat.bulk_threshold} devices or more?` }, { t: 'links', items: [{ label: 'See business sales', to: '/business' }] }, ...priceWatchAny(cat.types.flatMap((t) => t.models), cat.conditions));
  return page('/devices', 'Devices we buy', 'Find your model to see what we pay today by storage and condition. No price yet? Ask us and a person replies with an offer.', [['Home', '/'], ['Devices we buy']], b);
}

const photo = (id: string) => shopPhoto(origin(), id);
async function shop(): Promise<PageDoc> {
  const [items, kinds] = await Promise.all([shopList(), shopKinds()]);
  return page('/shop', 'Shop used devices', 'Quality-checked phones, tablets and laptops at fair prices. Every device is inspected, wiped and IMEI checked before it is listed.', [['Home', '/'], ['Shop']], [
    ...(kinds.some((k) => k.open) ? [{ t: 'h2', text: PICK_TITLE } as Block, { t: 'p', text: PICK_LEAD } as Block, { t: 'links', items: kinds.filter((k) => k.open).map((k) => ({ label: `${k.label}: ${kindLine(k, PICK_WORDS).replace('From', 'from')}`, to: k.href })) } as Block, { t: 'h2', text: 'Every device' } as Block] : []),
    ...(items.length ? [{ t: 'cards', items: items.map((i) => ({ title: i.title, text: `${[i.storage, i.colour].filter(Boolean).join(', ')}${[i.storage, i.colour].some(Boolean) ? '. ' : ''}${dollars(i.price_cents)} CAD`, to: shopPath(i.number), badge: i.status === 'reserved' ? `${i.condition_label}, Reserved` : i.condition_label, image: i.photos[0] ? photo(i.photos[0]) : '', alt: `${i.title}${i.storage ? `, ${i.storage}` : ''}` })) } as Block]
      : [{ t: 'h2', text: 'No devices for sale right now.' } as Block, { t: 'p', text: 'We add devices as they pass inspection. Selling one instead? See what we pay.' } as Block, { t: 'links', items: [{ label: 'See what we pay', to: '/devices' }] } as Block]),
    ...await newsBlock(),
    { t: 'p', text: 'Pick a device and ask to buy it. A person on the team confirms it is yours, how you pay and how you get it. Want to sell a device?' }, { t: 'links', items: [{ label: 'Get an instant quote', to: '/' }] }]);
}
async function shopDevice(n: string, picked?: ShopItem): Promise<PageDoc | null> {
  const i = picked ?? await shopItem(n); if (!i) return null;
  const name = [i.title, i.storage].filter(Boolean).join(' ');
  return page(shopPath(i.number), `Used ${name}`, `${i.condition_label} condition. Inspected, wiped and IMEI checked.`, [['Home', '/'], ['Shop', '/shop'], [name]], [
    ...(picked ? [{ t: 'note', kind: 'ok', text: pickedText(i.kind_label!) } as Block, { t: 'links', items: [{ label: 'Pick another kind', to: '/shop' }] } as Block] : []),
    ...(i.photos.length ? i.photos.map((p, k): Block => ({ t: 'image', url: photo(p), alt: `${name}, photo ${k + 1}` })) : [{ t: 'image', url: '', alt: name } as Block]),
    { t: 'stat', items: [{ label: 'Price', value: `${dollars(i.price_cents)} CAD` }] },
    ...(i.status === 'reserved' ? [{ t: 'note', kind: 'warn', text: 'Reserved for another buyer. Ask to be next.' } as Block] : []),
    { t: 'h2', text: 'Details' }, { t: 'list', items: ([['Model', i.title], ['Storage', i.storage], ['Colour', i.colour], ['Condition', `${i.condition_label}: ${i.condition_summary}`], ['Shop number', i.number]] as const).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`) },
    ...(i.description ? [{ t: 'h2', text: 'About this device' } as Block, { t: 'p', text: i.description } as Block] : []),
    { t: 'links', items: [{ label: 'How we grade condition', to: '/devices#conditions' }, { label: 'Back to the shop', to: '/shop' }] },
    { t: 'h2', text: 'Ask to buy this device' }, { t: 'p', text: 'Send your details. A person on the team confirms the device is yours, how you pay and how you get it.' }, leadForm('buy', { item: i.number, pick: picked ? i.kind! : undefined }), ...await newsBlock({ kind: i.kind })]);
}

async function broken(): Promise<PageDoc> {
  const [cat, s] = await Promise.all([catalogue(), siteFacts()]); const grade = brokenGrade(cat);
  return page(BROKEN.path, BROKEN.h1, BROKEN.lead, [['Home', '/'], ['Devices we buy', '/devices'], ['Broken or cracked']], [
    { t: 'h2', text: 'Get your quote' }, { t: 'estimator' },
    ...(grade ? [{ t: 'h2', text: 'What counts as broken or cracked' } as Block, { t: 'p', text: grade.summary } as Block, { t: 'list', items: grade.checklist } as Block, { t: 'links', items: [{ label: 'How we grade every condition', to: '/devices#conditions' }] } as Block] : []),
    { t: 'h2', text: 'How to sell it' }, { t: 'steps', items: howItWorks(s) },
    ...brokenGroups(cat).flatMap((g): Block[] => [{ t: 'h2', text: g.title }, { t: 'links', items: g.models.map((m) => ({ label: m.name, to: m.href! })) }]),
    { t: 'h2', text: 'Questions about selling a broken device' }, { t: 'faq', items: faqItems(brokenFaq(s)) }]);
}

async function compareHub(): Promise<PageDoc> {
  const [cat, s] = await Promise.all([catalogue(), siteFacts()]);
  const b: Block[] = [{ t: 'h2', text: 'Three ways, side by side' }, { t: 'table', head: WAYS_HEAD, rows: ways(s) }, ...compareGroups(cat).flatMap((g): Block[] => [{ t: 'h2', text: g.title }, { t: 'links', items: g.models.flatMap((m) => m.links!.map((l, i) => ({ label: `${m.name}: ${i ? 'sell to us or yourself' : 'sell or trade in'}`, to: l.href }))) }])];
  b.push({ t: 'p', text: 'BuyBack Program is not affiliated with any store, carrier or marketplace. We only state our own prices and terms.' });
  return page('/compare', WAYS_TITLE, 'Pick your model. Each page puts our price for it today next to the other ways to part with it.', [['Home', '/'], ['Compare']], b);
}
const WAY = { 'trade-in': { short: 'a trade-in', title: 'trade it in' }, 'private-sale': { short: 'a private sale', title: 'sell it yourself' } } as const;
async function compare(channel: string, model: string): Promise<PageDoc | null> {
  const ch = channel === 'sell-vs-trade-in' ? 'trade-in' : channel === 'sell-vs-private-sale' ? 'private-sale' : null;
  const d = ch ? await comparePage(ch, model) : null;
  if (!d || d.status !== 'ok') return null;
  const w = WAY[d.channel]; const m = d.model;
  const rows: Array<[string, string, string]> = d.channel === 'trade-in' ? [
    ['What you get', d.top_cents ? `Money: ${dollars(d.low_cents)} to ${dollars(d.top_cents)} today, by storage and condition` : 'Money: ask us, a person replies with an offer', 'Usually store credit or a gift card'],
    ['When you can sell', 'Any time, with or without buying something new', 'Depends on the store or carrier: some ask you to buy something new'],
    ['Payment', `${d.payout_methods || 'Interac e-Transfer'}${d.payout_time ? `, ${d.payout_time}` : ''}`, 'Ask when the credit or gift card reaches you'],
    ['If the condition differs', `A revised offer you can accept, or the device back at no cost within ${d.return_days} days`, 'Ask before you hand it over'],
    ['Your data', 'We erase every device we buy', 'Ask how the device is erased']] : [
    ['Price', d.top_cents ? `${dollars(d.low_cents)} to ${dollars(d.top_cents)} today, held ${d.quote_valid_days} days once you get your quote` : `Ask us: a person replies with an offer, held ${d.quote_valid_days} days`, 'The price a buyer agrees to, which can be more than we pay'],
    ['Your time', 'A two-minute quote, then a prepaid label or a drop-off', 'Photos, a listing, questions, meeting strangers'],
    ['Payment risk', `We pay you by ${d.payout_methods || 'Interac e-Transfer'}${d.payout_time ? `, ${d.payout_time}` : ''}`, 'Fake payments and returns are your risk'],
    ['If something is wrong', `A revised offer, or the device back at no cost within ${d.return_days} days`, 'Disputes with the buyer are yours to settle'],
    ['Your data', 'We erase every device we buy', 'You erase it yourself before you hand it over']];
  const qa = [{ question: `How much do you pay for ${an(m.name)} ${m.name}?`, answer: d.top_cents ? `Today we pay ${dollars(d.low_cents)} to ${dollars(d.top_cents)} for ${an(m.name)} ${m.name}, depending on storage and condition. This page lists every price.` : `We have no online price for ${an(m.name)} ${m.name} today. Send us the details and a person replies with an offer.` },
    { question: 'How long is your price held?', answer: `Your quote holds the price for ${d.quote_valid_days} days. We confirm it when we inspect the device.` },
    { question: 'What if my device is in worse condition than I said?', answer: `You get a revised offer. Accept it, or decline and we send the device back at no cost within ${d.return_days} days.` }];
  const other = d.channel === 'trade-in' ? 'private-sale' : 'trade-in';
  return page(`/compare/sell-vs-${d.channel}/${m.slug}`, `${m.name}: sell it to us or ${w.title}?`, `What we pay today and what each way asks of you. Prices checked ${d.updated_on ? longDate(d.updated_on) : 'today'}.`, [['Home', '/'], ['Devices we buy', '/devices'], [`${m.name}: sell or ${w.title}`]], [
    { t: 'h2', text: 'Side by side' }, { t: 'table', head: ['', 'Selling to BuyBack Program', w.short.charAt(0).toUpperCase() + w.short.slice(1)], rows },
    { t: 'p', text: 'BuyBack Program is not affiliated with any store, carrier or marketplace. We only state our own prices and terms.' },
    ...(d.prices.length ? [{ t: 'h2', text: `What we pay for ${an(m.name)} ${m.name} today` } as Block, { t: 'list', items: d.prices.map((x) => `${x.storage}, ${x.label}: ${dollars(x.price_cents)}`) } as Block] : []), { t: 'cta', label: d.prices.length ? `Get my ${m.name} quote` : `Ask for a ${m.name} offer`, to: `/worth/${m.slug}` },
    { t: 'h2', text: 'Questions' }, { t: 'faq', items: faqItems(qa) },
    ...(d.related.length ? [{ t: 'h2', text: 'Compare other models' } as Block, { t: 'links', items: [...d.related.map((r) => ({ label: `${r.name}: sell or ${w.title}`, to: `/compare/sell-vs-${d.channel}/${r.slug}` })), { label: `${m.name}: sell or ${WAY[other].title}`, to: `/compare/sell-vs-${other}/${m.slug}` }] } as Block] : [])]);
}

async function fr(kind: 'fr-home' | 'fr-faq' | 'fr-how' | 'fr-worth', a: string[]): Promise<PageDoc | null> {
  const s = await siteFacts(); if (!s.lang_fr_on) return null;
  const en = { label: 'English', to: kind === 'fr-faq' ? '/faq' : kind === 'fr-how' ? '/how-it-works' : '/' };
  if (kind === 'fr-home') {
    const cat = await catalogue();
    return page('/fr', FR.homeTitle, FR.homeLead, [['Accueil', '/fr'], ['Vendre un appareil']], [{ t: 'h2', text: 'Comment ça marche' }, { t: 'steps', word: 'Étape', items: FR.steps.map(([title, text]) => ({ title, text })) }, 
      ...frGroups(cat).flatMap((g): Block[] => [{ t: 'h2', text: g.title }, { t: 'links', items: g.models.map((m) => ({ label: `${m.name}: ${m.note}`, to: m.href! })) }]), { t: 'links', items: [{ label: 'Comment ça marche, étape par étape', to: '/fr/comment-ca-marche' }, { label: 'Questions et réponses', to: '/fr/faq' }] },
      { t: 'p', text: FR.noteEnglish }, { t: 'links', items: [{ label: FR.ctaQuote, to: '/' }, en] }]);
  }
  if (kind === 'fr-faq') return page('/fr/faq', 'Questions et réponses', 'Offres, inspection, paiement et ce que nous achetons, en mots simples.', [['Accueil', '/fr'], ['Questions']], [{ t: 'faq', items: FR_FAQ.map((f) => ({ q: f.question, a: f.answer })) }, { t: 'p', text: FR.noteEnglish }, { t: 'links', items: [{ label: 'Voir les appareils que nous achetons', to: '/fr' }, en] }]);
  if (kind === 'fr-how') return page('/fr/comment-ca-marche', 'Comment vendre votre appareil', 'Quatre étapes, d’une offre en quelques secondes jusqu’au paiement.', [['Accueil', '/fr'], ['Comment ça marche']], [{ t: 'steps', word: 'Étape', items: FR.steps.map(([title, text]) => ({ title, text })) }, { t: 'p', text: FR.noteEnglish }, { t: 'links', items: [{ label: FR.ctaQuote, to: '/' }, en] }]);
  const d = await seoPage('worth', a[0]!, null);
  if (d.status !== 'ok' || !d.model) return null;
  const m = d.model; const intro = await rpc<string | null>('fr_intro', { p_slug: m.slug }).catch(() => null);
  const conds = [...new Set(d.prices.map((p) => p.condition))], storages = [...new Set(d.prices.map((p) => p.storage))];
  return page(`/fr/valeur/${m.slug}`, `Combien vaut mon ${m.name}?`, d.top_price_cents ? `Notre offre actuelle: de ${frMoney(d.low_price_cents)} à ${frMoney(d.top_price_cents)} selon le stockage et l'état.` : FR.noPrice, [['Accueil', '/fr'], [`Valeur d'un ${m.name}`]], [
    ...(intro ? [{ t: 'p', text: intro } as Block] : []),
    ...(d.prices.length ? [{ t: 'h2', text: `Prix pour un ${m.name}, fixés le ${frDate(d.updated_on)}` } as Block, { t: 'table', head: ['Stockage', ...conds.map((c) => FR_COND[c] ?? c)], rows: storages.map((st) => [st, ...conds.map((c) => { const p = d.prices.find((x) => x.storage === st && x.condition === c); return p ? frMoney(p.price_cents) : 'Écrivez-nous'; })]) } as Block] : []),
    { t: 'p', text: FR.noteEnglish }, { t: 'links', items: [{ label: FR.ctaQuote, to: `/worth/${m.slug}` }, { label: 'Tous les appareils', to: '/fr' }] }]);
}

async function certificate(code: string): Promise<PageDoc> {
  const c = await checkCertificate(code), w = certificateWords(c);
  return page(`/certificate/${code}`, w.title, undefined, [['Home', '/'], ['Check a certificate']], [{ t: 'note', kind: c ? 'ok' : 'bad', text: w.text }, ...(w.rows.length ? [{ t: 'table', head: w.head, rows: w.rows } as Block] : []), { t: 'p', text: w.note }, { t: 'links', items: [{ label: 'Write to us', to: '/contact' }] }]);
}

async function signIn(): Promise<PageDoc> {
  return page('/sign-in', 'Staff sign-in', 'Staff sign in with a phone key. Make yours on the website: Help, My account. Selling a device? No account needed.', [['Home', '/'], ['Staff sign-in']], [{ t: 'links', items: [{ label: 'Get a quote', to: '/' }] }]);
}

async function catchAll(path: string): Promise<PageAnswer | null> {
  if (path.length <= 200 && /^\/[a-z0-9/_.-]+$/i.test(path)) { const to = await rpc<string | null>('redirect_for', { p_path: path }).catch(() => null); if (to && to.startsWith('/')) return { redirect: to }; }
  return null;
}

/** The pages with no offer bar, as on the site: the home page (it has a section for each offer), the buying side (REQ-082) and pages that are not content. */
const NO_OFFERS = new Set<Route['kind']>(['home', 'shop', 'shop-item', 'shop-pick', 'buy-hub', 'buy', 'certificate', 'signin', 'catch-all']);
/** Every offer at the end of a page: the site's bar (src/components/OfferBar.tsx) from the same list. */
async function withOffers(kind: Route['kind'], doc: PageAnswer | null): Promise<PageAnswer | null> {
  if (!doc || 'redirect' in doc || NO_OFFERS.has(kind)) return doc;
  const lang = kind.startsWith('fr-') ? 'fr' : 'en', list = offerList(await siteFacts(), lang);
  return { ...doc, blocks: [...doc.blocks, { t: 'h2', text: OFFERS_TITLE[lang] }, { t: 'links', items: list.map((o) => ({ label: `${o.label}: ${o.hint}`, to: o.href })) }, { t: 'h2', text: DEVICES_TITLE[lang] }, { t: 'links', items: deviceLinks(lang).map((d) => ({ label: d.label, to: d.href })) }] };
}

/** The doc for a site path, a redirect, or null (the site answers 404). */
export const buildPage = async (path: string): Promise<PageAnswer | null> => withOffers(classify(path).kind, await pageFor(path));
async function pageFor(path: string): Promise<PageAnswer | null> {
  const r: Route = classify(path); const a = r.a;
  switch (r.kind) {
    case 'home': return home();
    case 'about': return about();
    case 'faq': return faq();
    case 'how': return how();
    case 'contact': return contactPage();
    case 'terms': return legal('terms');
    case 'privacy': return legal('privacy');
    case 'cancellation': return cancellation();
    case 'blog': return blog();
    case 'blog-post': return blogPost(a[0]!);
    case 'notes': return notes();
    case 'note': return note(a[0]!);
    case 'guides': return guides();
    case 'guide': return guide(a[0]!);
    case 'careers': return careers();
    case 'events': return events();
    case 'event': return event(a[0]!);
    case 'devices': return devices();
    case 'broken': return broken();
    case 'shop': return shop();
    case 'shop-pick': { const i = await shopPick(a[0]!); return i ? shopDevice(i.number, i) : shop(); }
    case 'shop-item': return shopDevice(a[0]!);
    case 'buy-hub': return buyHub();
    case 'compare-hub': return compareHub();
    case 'compare': return compare(a[0]!, a[1]!);
    case 'fr-home': case 'fr-faq': case 'fr-how': case 'fr-worth': return fr(r.kind, a);
    case 'certificate': return certificate(a[0]!);
    case 'person': return person(a[0]!);
    case 'signin': return signIn();
    case 'catch-all': return catchAll(path);
    default: return buildFamily(r);
  }
}
