// REQ-094: the pure parts of the public pages for the native app: address reading, the board and text converters that turn the
// site's own page data into doc blocks, and the lead form. No server or database import, so it runs in unit tests.
import { kindOf } from '../../shop/pick.ts';
import { pageField } from '@almash/kit/track';
import type { Block, Cta, FormField, PageDoc } from '../doc.ts';
import type { VizSection } from '@almash/kit/seo-viz';

/** A small heading line above a heading: the app draws the part before the line break as the site's eyebrow label. */
export const eyebrow = (label: string, heading: string): string => `${label}\n${heading}`;

// ---- addresses -------------------------------------------------------------------------------------------------------
export type RouteKind =
  | 'home' | 'about' | 'faq' | 'how' | 'contact' | 'terms' | 'privacy' | 'cancellation' | 'careers' | 'devices' | 'broken' | 'search' | 'signin'
  | 'blog' | 'blog-post' | 'notes' | 'note' | 'guides' | 'guide' | 'events' | 'event' | 'shop' | 'shop-item' | 'shop-pick' | 'buy-hub' | 'buy' | 'compare-hub' | 'compare'
  | 'fr-home' | 'fr-faq' | 'fr-how' | 'fr-worth' | 'in-hub' | 'in-place' | 'sell-model' | 'sell-place' | 'type' | 'type-hub' | 'worth' | 'grid'
  | 'business' | 'business-place' | 'industry' | 'certificate' | 'person' | 'catch-all';
export interface Route { kind: RouteKind; a: string[] }
export const TYPE_PAGES: Record<string, string> = { 'sell-iphone': 'iphone', 'sell-ipad': 'ipad', 'sell-macbook': 'macbook', 'sell-samsung-galaxy': 'samsung-galaxy', 'sell-google-pixel': 'google-pixel', 'sell-other-android': 'other-android' };
const STATIC: Record<string, RouteKind> = { about: 'about', faq: 'faq', 'how-it-works': 'how', contact: 'contact', terms: 'terms', privacy: 'privacy', cancellation: 'cancellation', careers: 'careers', devices: 'devices', 'sell-broken': 'broken', search: 'search', 'sign-in': 'signin',
  blog: 'blog', notes: 'notes', guides: 'guides', events: 'events', shop: 'shop', buy: 'buy-hub', compare: 'compare-hub', business: 'business', in: 'in-hub' };
const ONE: Record<string, RouteKind> = { blog: 'blog-post', notes: 'note', guides: 'guide', events: 'event', shop: 'shop-item', worth: 'worth', business: 'business-place', in: 'in-place', sell: 'sell-model', certificate: 'certificate', p: 'person' };

/** The page kind for a site path, in the order Next.js picks routes (a fixed page beats a catch-all). */
export function classify(path: string): Route {
  const s = path.split('?')[0]!.split('#')[0]!.split('/').filter(Boolean);
  const first = s[0], n = s.length;
  if (n === 0) return { kind: 'home', a: [] };
  if (n === 1 && STATIC[first!]) return { kind: STATIC[first!]!, a: [] };
  if (n === 1 && first === 'fr') return { kind: 'fr-home', a: [] };
  if (first === 'fr' && n === 2 && s[1] === 'faq') return { kind: 'fr-faq', a: [] };
  if (first === 'fr' && n === 2 && s[1] === 'comment-ca-marche') return { kind: 'fr-how', a: [] };
  if (first === 'fr' && n === 3 && s[1] === 'valeur') return { kind: 'fr-worth', a: [s[2]!] };
  if (first === 'sign-in' && n === 2 && s[1] === 'local') return { kind: 'catch-all', a: s };
  if (first === 'compare' && n === 3) return { kind: 'compare', a: [s[1]!, s[2]!] };
  if (first === 'sell' && n === 3) return { kind: 'sell-place', a: [s[1]!, s[2]!] };
  if (first === 'worth' && n === 4) return { kind: 'worth', a: [s[1]!, s[2]!, s[3]!] };
  if (first === 'business' && n >= 3 && n <= 4 && /^sell-/.test(s[1]!) && TYPE_PAGES[s[1]!]) return { kind: 'industry', a: [TYPE_PAGES[s[1]!]!, s[2]!, ...(n === 4 ? [s[3]!] : [])] };
  if (first && TYPE_PAGES[first] && n === 1) return { kind: 'type-hub', a: [TYPE_PAGES[first]!] };
  if (first && TYPE_PAGES[first] && n === 2) return { kind: 'type', a: [TYPE_PAGES[first]!, s[1]!] };
  if (n === 3 && first === 'shop' && s[1] === 'pick') return { kind: 'shop-pick', a: [s[2]!] };
  if (n === 2 && first && ONE[first]) return { kind: ONE[first]!, a: [s[1]!] };
  if (n >= 2 && first === 'buy') return { kind: 'buy', a: s.slice(1) };
  if (n >= 2 && (first === 'offer' || first === 'trade-in' || first === 'cash-for')) return { kind: 'grid', a: [first, ...s.slice(1)] };
  return { kind: 'catch-all', a: s };
}

/** A site path from the app: "/about", no web address, no odd characters. null when it is not a clean path. */
export function cleanPath(raw: string | null): string | null {
  if (!raw || raw.length > 300 || !raw.startsWith('/') || raw.startsWith('//')) return null;
  const p = raw.split('#')[0]!.split('?')[0]!;
  return /^\/[A-Za-z0-9/_.\-%]*$/.test(p) ? p : null;
}

// ---- the site's board sections as blocks ---------------------------------------------------------------------------
/** One board section (kit seo-viz) as blocks: heading, figures, text, chart as a list, table, timeline as a list, links. */
export function vizBlocks(s: VizSection): Block[] {
  const out: Block[] = [{ t: 'h2', text: s.heading }];
  if (s.stats?.length) out.push({ t: 'stat', items: s.stats.map((x) => ({ label: x.label, value: x.unit ? `${x.value} ${x.unit}` : x.value })) });
  for (const p of s.paras) if (p.trim()) out.push({ t: 'p', text: p });
  if (s.gauge) out.push({ t: 'stat', items: [{ label: s.gauge.label, value: `${s.gauge.value} of ${s.gauge.max}` }] });
  if (s.chart?.bars.length) { out.push({ t: 'p', text: s.chart.caption }); out.push({ t: 'list', items: s.chart.bars.map((b) => `${b.label}: ${b.text}`) }); }
  if (s.table?.rows.length) out.push({ t: 'table', head: s.table.head, rows: s.table.rows });
  if (s.timeline?.length) out.push({ t: 'list', items: s.timeline.map((w) => `${w.when}: ${w.title}${w.sub ? `. ${w.sub}` : ''}`) });
  if (s.links?.length) out.push({ t: 'links', items: s.links.map((l) => ({ label: l.label, to: l.href })) });
  return out;
}
export const vizAll = (sections: ReadonlyArray<VizSection | null | undefined | false>): Block[] => sections.flatMap((s) => (s ? vizBlocks(s) : []));

// ---- text ------------------------------------------------------------------------------------------------------------
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '...' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? m));
const tidy = (s: string) => decode(s).replace(/\s+/g, ' ').trim();

/** Inline Markdown as plain text; links to site paths come back as links, other links keep only their words. */
export function inlineText(src: string): { text: string; links: Cta[] } {
  const links: Cta[] = [];
  let t = src.replace(/`([^`\n]+)`/g, '$1').replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => { if (url.startsWith('/') && !url.startsWith('//')) links.push({ label, to: url }); return label; });
  t = t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1');
  return { text: t.trim(), links };
}
const abs = (src: string, origin: string) => (src.startsWith('/') && !src.startsWith('//') ? `${origin}${src}` : src);
const noteKind = (label: string): 'ok' | 'warn' | 'bad' => (/^(watch out|important)$/i.test(label) ? 'bad' : /^(tip|good to know|note)$/i.test(label) ? 'ok' : 'warn');

/** The guides' Markdown (headings, steps, bullets, tips, tables, screenshots) as blocks. `origin` makes picture addresses whole. */
export function mdBlocks(md: string, origin: string): Block[] {
  const out: Block[] = [];
  const addText = (raw: string) => { const { text, links } = inlineText(raw); if (text) out.push({ t: 'p', text }); if (links.length) out.push({ t: 'links', items: links }); };
  for (const chunk of md.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const first = lines[0]!;
    if (/^:::/.test(first)) continue;
    const h = /^(#{1,4})\s+(.*)$/.exec(first);
    if (h) { out.push({ t: 'h2', text: inlineText(h[2]!).text }); if (lines.length > 1) addText(lines.slice(1).join(' ')); continue; }
    const img = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/.exec(first);
    if (img && lines.length === 1) { out.push({ t: 'image', url: abs(img[2]!, origin), alt: img[1] || 'Screenshot' }); continue; }
    if (lines.every((l) => /^\d+\.\s/.test(l))) { out.push({ t: 'steps', items: lines.map((l) => ({ title: inlineText(l.replace(/^\d+\.\s+/, '')).text, text: '' })) }); continue; }
    if (lines.every((l) => /^[-*]\s/.test(l))) { out.push({ t: 'list', items: lines.map((l) => inlineText(l.replace(/^[-*]\s+/, '')).text) }); continue; }
    if (lines.every((l) => l.startsWith('>'))) {
      const body = lines.map((l) => l.replace(/^>\s?/, '')).join(' ');
      const m = /^([A-Za-z ]{3,20}):\s*(.*)$/.exec(body);
      out.push({ t: 'note', kind: m ? noteKind(m[1]!) : 'ok', text: inlineText(m ? `${m[1]}: ${m[2]}` : body).text }); continue;
    }
    if (lines.length >= 2 && lines.every((l) => l.startsWith('|'))) {
      const cells = (l: string) => l.replace(/^\||\|$/g, '').split('|').map((c) => inlineText(c.trim()).text);
      const rows = lines.filter((l) => !/^\|[\s:|-]+\|?$/.test(l)).map(cells);
      if (rows.length) out.push({ t: 'table', head: rows[0]!, rows: rows.slice(1) });
      continue;
    }
    addText(lines.join(' '));
  }
  return out;
}

/** A post's cleaned HTML (the blog feed) as blocks: headings, paragraphs, lists, pictures. Links keep their words. */
export function htmlBlocks(html: string, origin: string): Block[] {
  const out: Block[] = [];
  const re = /<(h[1-4])[^>]*>([\s\S]*?)<\/\1>|<(ul|ol)[^>]*>([\s\S]*?)<\/\3>|<p[^>]*>([\s\S]*?)<\/p>|<img[^>]*>|<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi;
  const strip = (s: string) => tidy(s.replace(/<[^>]+>/g, ' '));
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[1]) { const t = strip(m[2]!); if (t) out.push({ t: 'h2', text: t }); }
    else if (m[3]) { const items = [...m[4]!.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map((x) => strip(x[1]!)).filter(Boolean); if (items.length) out.push(m[3].toLowerCase() === 'ol' ? { t: 'steps', items: items.map((title) => ({ title, text: '' })) } : { t: 'list', items }); }
    else if (m[5] !== undefined) { const img = /<img[^>]*src="([^"]+)"[^>]*>/i.exec(m[5]); const t = strip(m[5]); if (img) out.push({ t: 'image', url: abs(img[1]!, origin), alt: /alt="([^"]*)"/i.exec(m[5])?.[1] || 'Picture' }); if (t) out.push({ t: 'p', text: t }); }
    else if (m[6] !== undefined) { const t = strip(m[6]); if (t) out.push({ t: 'note', kind: 'ok', text: t }); }
    else { const src = /src="([^"]+)"/i.exec(m[0]); if (src) out.push({ t: 'image', url: abs(src[1]!, origin), alt: /alt="([^"]*)"/i.exec(m[0])?.[1] || 'Picture' }); }
  }
  if (!out.length) { const t = strip(html); if (t) out.push({ t: 'p', text: t }); }
  return out;
}

// ---- the lead form (the site's LeadForm, field for field) ------------------------------------------------------------
export type LeadKind = 'sell' | 'bulk' | 'contact' | 'ask_us' | 'buy';
export const LEAD_KINDS: readonly LeadKind[] = ['sell', 'bulk', 'contact', 'ask_us', 'buy'];
const HEARD = ['Google search', 'A friend or family member', 'Social media', 'An ad', 'I sold to you before', 'Other'];
export const BANDS = ['10 to 25', '26 to 50', '51 to 100', '101 to 250', 'More than 250'];
const opt = (xs: string[]) => xs.map((x) => ({ value: x, label: x }));
const SUBMIT: Record<LeadKind, string> = { sell: 'Send my sell request', bulk: 'Request a bulk quote', contact: 'Send', ask_us: 'Send', buy: 'Ask to buy this device' };

/** The form block of one lead kind. `item` is a shop number for kind buy. The form id is "kind" or "kind:item". */
export function leadForm(kind: LeadKind, o: { dropoff?: boolean; item?: string; pick?: string; modelName?: string; title?: string } = {}): Extract<Block, { t: 'form' }> {
  const f: FormField[] = [{ name: 'name', label: 'Your name', kind: 'text', required: true }];
  if (kind === 'bulk') f.push({ name: 'company', label: 'Company name', kind: 'text', required: true });
  f.push({ name: 'email', label: 'Email address', kind: 'email' }, { name: 'phone', label: 'Phone number', kind: 'phone' });
  if (kind === 'sell' || kind === 'ask_us') f.push({ name: 'model_name', label: 'Device model', kind: 'text', required: true, hint: o.modelName ?? 'iPhone 13 Pro, 256GB' });
  if (kind === 'sell') {
    f.push({ name: 'bonus_code', label: 'Bonus code (optional)', kind: 'text' });
    f.push({ name: 'route', label: 'How will you send it?', kind: 'pick', options: [{ value: 'mail', label: 'Mail it in (prepaid label)' }, ...(o.dropoff ? [{ value: 'dropoff', label: 'Drop it off' }] : [])] });
  }
  if (kind === 'bulk') { f.push({ name: 'device_count', label: 'How many devices?', kind: 'pick', options: opt(BANDS) }); f.push({ name: 'device_types', label: 'Device types', kind: 'text', hint: 'iPhones and iPads' }); }
  f.push({ name: 'heard_from', label: 'How did you hear about us?', kind: 'pick', options: [{ value: '', label: 'Choose one (optional)' }, ...opt(HEARD)] });
  f.push({ name: 'message', label: kind === 'contact' ? 'Your message' : 'Anything we should know? (optional)', kind: 'long', required: kind === 'contact' });
  f.push({ name: 'consent_marketing', label: 'Send me BuyBack Program offers and price updates by email. You can unsubscribe in one click at any time.', kind: 'pick', options: [{ value: '', label: 'No thanks' }, { value: 'on', label: 'Yes, send me offers' }] });
  return { t: 'form', id: o.item ? `${kind}:${o.item}${o.pick ? `:${o.pick}` : ''}` : kind, title: o.title, fields: f, submit: SUBMIT[kind], done: 'Thank you. We have it.\nA confirmation is on its way to your email. A person replies soon.' };
}

/** A form id as the kind, the shop number and the kind of device it was picked for (REQ-053), or null. */
export function readFormId(id: unknown): { kind: LeadKind; item: string | null; pick?: string } | null {
  if (typeof id !== 'string') return null;
  const [k, item, pick] = id.split(':');
  if (!(LEAD_KINDS as readonly string[]).includes(k!)) return null;
  if (item !== undefined && !(k === 'buy' && /^S[0-9]{4,8}$/i.test(item))) return null;
  return { kind: k as LeadKind, item: item ? item.toUpperCase() : null, ...(item && kindOf(pick) ? { pick } : {}) };
}

/** The body the site's submitLead expects, built from an app form post. The same fields, the same limits. */
export function leadBody(b: unknown): { ok: true; raw: Record<string, unknown> } | { ok: false; message: string } {
  const o = b && typeof b === 'object' ? (b as Record<string, unknown>) : {};
  const id = readFormId(o.form);
  if (!id) return { ok: false, message: 'The form could not be read. Reload the page and try again.' };
  const vals = o.values && typeof o.values === 'object' ? (o.values as Record<string, unknown>) : {};
  const s = (k: string, n: number) => (typeof vals[k] === 'string' ? (vals[k] as string).slice(0, n) : '');
  const raw: Record<string, unknown> = { kind: id.kind, item: id.item ?? undefined, pick: id.pick, name: s('name', 120), email: s('email', 254), phone: s('phone', 40), message: s('message', 4000),
    company: s('company', 160), device_count: s('device_count', 20), device_types: s('device_types', 200), heard_from: s('heard_from', 80), bonus_code: s('bonus_code', 24), model_name: s('model_name', 80),
    route: s('route', 10), consent_marketing: vals.consent_marketing === 'on', website: s('website', 40), path: pageField(o.path), via: typeof o.via === 'string' ? o.via.slice(0, 40) : undefined };
  if (Array.isArray(o.items)) raw.items = o.items; // the device list of the estimator; checked where the lead is made
  if (typeof o.quote_id === 'string' && /^[0-9a-f-]{36}$/.test(o.quote_id)) { raw.quote_id = o.quote_id; for (const k of ['model_name', 'storage', 'condition_label'] as const) { const v = typeof o[k] === 'string' ? (o[k] as string).slice(0, 80) : ''; if (v) raw[k] = v; } }
  return { ok: true, raw };
}

/** The contact lines the site shows: email, phone, WhatsApp. A line the settings leave empty is not shown. */
export function contactLinks(f: { site_email: string; site_phone: string; site_whatsapp: string }, phoneDisplay: (e: string) => string): Cta[] {
  return [
    ...(f.site_whatsapp ? [{ label: 'WhatsApp us', to: `https://wa.me/${f.site_whatsapp}` }] : []),
    ...(f.site_phone ? [{ label: `Call ${phoneDisplay(f.site_phone)}`, to: `tel:${f.site_phone}` }] : []),
    ...(f.site_email ? [{ label: f.site_email, to: `mailto:${f.site_email}` }] : [])
  ];
}

// ---- the page frame --------------------------------------------------------------------------------------------------
export type PageAnswer = PageDoc | { redirect: string };
export type Trail = Array<readonly [string, string?]>;
/** A page: the heading and lead first (as the site's Page frame), then the blocks. Only linked trail steps are kept. */
export function page(path: string, title: string, lead: string | undefined, trail: Trail, blocks: Block[]): PageDoc {
  return { path, title, description: lead, trail: trail.filter((t): t is readonly [string, string] => !!t[1]).map(([label, to]) => ({ label, to })), blocks: [{ t: 'hero', title, lead }, ...blocks] };
}
