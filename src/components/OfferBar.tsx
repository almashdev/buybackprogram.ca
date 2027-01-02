import Link from 'next/link';
import { Bell, Building2, CalendarDays, Hammer, Layers, Package, Smartphone, Ticket, type LucideIcon } from 'lucide-react';
import { DEVICES_TITLE, OFFERS_TITLE, deviceLinks, offerList, type OfferId, type OfferLang } from '@/features/offers/offers';
import { siteFacts } from '@/server/site';

const ICON: Record<OfferId, LucideIcon> = { one: Smartphone, several: Layers, business: Building2, broken: Hammer, send: Package, alerts: Bell, bonus: Ticket, events: CalendarDays };

/** Every offer as a compact bar above the footer (REQ-012): two a row on a phone, four on a wide screen. Page() in Chrome.tsx puts it on each public page but the home page, which has a section for each. */
export async function OfferBar({ lang = 'en' }: { lang?: OfferLang }) {
  const list = offerList(await siteFacts(), lang);
  return (
    <nav aria-label={OFFERS_TITLE[lang]} data-offers="" className="bg-secondary border-t border-border px-6 py-8">
      <div className="max-w-[68.75rem] mx-auto"><p className="font-[var(--font-clash)] text-navy text-lg font-semibold mb-3">{OFFERS_TITLE[lang]}</p>
        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">{list.map((o) => { const Icon = ICON[o.id]; return (
          <li key={o.id}><Link href={o.href} className="flex items-center gap-2 sm:gap-3 h-full min-h-12 rounded-lg border border-border bg-card px-3 py-2 text-navy hover:border-amber">
            <Icon className="w-5 h-5 shrink-0 text-amber-ink" aria-hidden="true" /><span className="min-w-0"><span className="block text-sm font-semibold leading-snug">{o.label}</span><span className="hidden sm:block text-xs text-grey-text mt-0.5">{o.hint}</span></span></Link></li>); })}</ul>
        <p className="font-semibold text-navy text-sm mt-6 mb-2">{DEVICES_TITLE[lang]}</p>
        <ul className="flex flex-wrap gap-2">{deviceLinks(lang).map((d) => <li key={d.href}><Link href={d.href} hrefLang={lang === 'fr' ? 'en-CA' : undefined} className="inline-flex items-center min-h-11 px-4 rounded-full border border-border bg-card text-navy text-sm hover:border-amber">{d.label}</Link></li>)}</ul></div>
    </nav>
  );
}
