import type { PageItem, PersonalPageMine } from '@almash/kit/personal-page/model';
import type { PlanData, PlanWords } from '@almash/kit/plans/model';
import type { Catalogue } from '@/server/site';

// Staff pages and plans (REQ-115, 0110): what the site, the portal and the phone app share. Pure code.

/** What the door answers for a person's own page (staff_read:my_page and every page write). */
export interface MyPage { mine: PersonalPageMine; plan: PlanData; name: string; replaced?: string | null }
/** One person of the Admin list (admin_read:staff_pages). `may`: this person may have a page now. */
export interface StaffPageRow {
  id: string; name: string; may: boolean; handle: string | null; live: boolean | null; taken_down: boolean; reason: string | null; items: number; domain: string | null; domain_live: boolean | null;
  plan: string; leads: number; last_day: string | null; granted: boolean; note: string | null;
}
export interface StaffPagesData { settings: { plans: Array<{ key: string; limits: { items: number | null } }>; page: { on: boolean; ref_days: number; reserved: string[]; blocked_words: string[] } }; rows: StaffPageRow[] }

export const ITEMS_TITLE = 'Devices I buy';
/** The plan cards in this site's words: only what the database enforces. */
export const WORDS: PlanWords = {
  features: { own_domain: 'Your own web address', no_badge: 'No "Powered by" line' },
  limits: { items: (n) => (n === null ? 'As many devices as you like' : `Up to ${n} devices`) },
  free: ['Your page on the BuyBack Program address', 'Messages go straight to your leads']
};
export const PRO_NOTE = 'Pro is not for sale. An Admin can include it for you at no charge.';
/** An included plan ends at the start of the day after its last one: the screens name the last day. */
export const lastDayPlan = (d: PlanData): PlanData => (d.subscription?.period_end ? { ...d, subscription: { ...d.subscription, period_end: new Date(Date.parse(d.subscription.period_end) - 1000).toISOString() } } : d);
/** Where a person's DNS points: a DNS-only name of this site beside the proxied main address. */
export const cnameTarget = (origin: string): string => `sites.${new URL(origin).hostname}`;

const upTo = (cents: number | null | undefined) => (cents ? `Up to $${Math.round(cents / 100).toLocaleString('en-CA')} today` : 'Ask us for a price');
/** Everything a page may show: each device type, then each model, with today's highest price from the price table. The ids are checked by app.page_items_ok. */
export function pageChoices(cat: Pick<Catalogue, 'types'>, base = '', via = ''): PageItem[] {
  const q = via ? `?via=${via}` : '';
  return [
    ...cat.types.map((t) => ({ id: `type:${t.id}`, title: t.plural[0]!.toUpperCase() === t.plural[0] || /^i[A-Z]/.test(t.plural) ? t.plural : t.plural[0]!.toUpperCase() + t.plural.slice(1), href: `${base}/sell-${t.id}${q}`, note: upTo(Math.max(0, ...t.models.map((m) => m.top_cents ?? 0))) })),
    ...cat.types.flatMap((t) => t.models.map((m) => ({ id: `model:${m.slug}`, title: m.name, href: `${base}/sell/${m.slug}${q}`, note: upTo(m.top_cents) })))
  ];
}
/** The cards of a page, in the order the person chose. A model we no longer buy is left out. */
export function pageCards(cat: Pick<Catalogue, 'types'>, ids: readonly string[], base = '', via = ''): PageItem[] {
  const all = new Map(pageChoices(cat, base, via).map((c) => [c.id, c]));
  return ids.flatMap((id) => all.get(id) ?? []);
}

const HOST = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const INTERNAL = /\.(internal|local|localhost|lan|home|corp)$/;
/** A host that could be somebody's own domain: a public name that is not this site's, or null. Numbers, localhost and the container's names are never looked up. */
export function foreignHost(raw: string | null | undefined, ours: readonly string[]): string | null {
  const h = (raw ?? '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (!HOST.test(h) || INTERNAL.test(h)) return null;
  return ours.some((d) => d && (h === d || h.endsWith(`.${d}`))) ? null : h;
}

/** The title (20 to 60 letters) and description (70 to 160) a page has in search and when it is shared. */
export function pageMetaOf(p: { name: string; headline: string | null; bio: string | null }): { title: string; description: string } {
  const long = `${p.name}: ${p.headline ?? ''}`;
  const title = p.headline && long.length >= 20 && long.length <= 60 ? long : p.name.length <= 40 ? `${p.name} at BuyBack Program` : p.name;
  const own = `${p.headline && title !== long ? `${p.headline.replace(/[.!?]?$/, '.')} ` : ''}${(p.bio ?? '').replace(/\s+/g, ' ').trim()}`.trim();
  const text = own.length >= 70 ? own : `${own ? `${own} ` : ''}Write to ${p.name} at BuyBack Program to sell a used phone, tablet or laptop: today's prices and how you get paid.`;
  return { title, description: text.length <= 158 ? text : `${text.slice(0, 155).replace(/\s+\S*$/, '')}...` };
}
