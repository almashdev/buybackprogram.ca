import type { SiteFacts } from '@/server/site';

// Every way to sell to us (platform REQ-012: "SEO pages carry every offer of that business in list bars and on every page").
// One list for the website's bar (src/components/OfferBar.tsx) and the phone app (src/features/mobile/modules/public-build.ts).
// Pure (unit tested). The shop is not an offer to a seller and never goes here (REQ-082).
export type OfferId = 'one' | 'several' | 'business' | 'broken' | 'send' | 'alerts' | 'bonus' | 'events';
export interface Offer { id: OfferId; label: string; hint: string; href: string }
export type OfferLang = 'en' | 'fr';
export const OFFERS_TITLE: Record<OfferLang, string> = { en: 'Every way to sell to us', fr: 'Toutes les façons de nous vendre un appareil' };

export function offerList(s: Pick<SiteFacts, 'dropoff_enabled' | 'events_on' | 'bulk_min_devices'>, lang: OfferLang = 'en'): Offer[] {
  const fr = lang === 'fr', o = (id: OfferId, href: string, en: [string, string], f: [string, string]): Offer => ({ id, href, label: (fr ? f : en)[0], hint: (fr ? f : en)[1] });
  return [
    o('one', fr ? '/fr' : '/devices', ['One device', 'Find your model and price'], ['Un appareil', 'Trouvez votre modèle et son prix']),
    o('several', '/#estimator', ['Several devices', 'One list, one quote'], ['Plusieurs appareils', 'Une liste, une offre']),
    o('business', '/business', ['Business and bulk', `${s.bulk_min_devices} devices or more`], ['Entreprise et lots', `${s.bulk_min_devices} appareils ou plus`]),
    o('broken', '/devices#conditions', ['Broken or cracked', 'It still has a price'], ['Brisé ou fissuré', 'Il a encore un prix']),
    o('send', fr ? '/fr/comment-ca-marche' : '/how-it-works', [s.dropoff_enabled ? 'By mail or drop-off' : 'By mail', 'Free prepaid label'], [s.dropoff_enabled ? 'Par la poste ou en personne' : 'Par la poste', 'Étiquette prépayée gratuite']),
    o('alerts', '/devices#price-alert', ['Price alerts', 'An email when a price goes up'], ['Alertes de prix', 'Un courriel quand un prix monte']),
    o('bonus', '/#get-offer', ['Bonus codes', 'Add yours to the sell form'], ['Codes bonis', 'Ajoutez le vôtre au formulaire']),
    ...(s.events_on ? [o('events', '/events', ['Trade-in days', 'Meet us in person'], ['Journées d’échange', 'Rencontrez-nous en personne'])] : [])
  ];
}
