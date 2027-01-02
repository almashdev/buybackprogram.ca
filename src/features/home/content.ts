import type { SiteFacts } from '@/server/site';

// The existing site's copy, kept. Promises (reply time, payout time and methods, service area) read the settings table,
// so the page never says more than the business does today.
/** The payout time as a stat tile's value: "within one business day of you accepting the final offer" is "Within one business day".
 *  Null (no tile) when it is still too long for a tile; the page's text always says it in full. */
export function payoutShort(text: string): string | null {
  const t = text.split(/\s+(?:of|after|once|from|when)\s+|,|\(/)[0]!.trim();
  return t && t.length <= 26 ? t.charAt(0).toUpperCase() + t.slice(1) : null;
}
/** "a" or "an" before a model name (an iPad, an iPhone, a Galaxy, an 11th gen). */
export const an = (name: string): string => (/^(i[A-Z]|[aeiouAEIOU]|8|11|18)/.test(name) ? 'an' : 'a');
/** One device of a type, in running text ("sell your Samsung Galaxy phone"). */
const ONE: Record<string, string> = { iphone: 'iPhone', ipad: 'iPad', macbook: 'MacBook', 'samsung-galaxy': 'Samsung Galaxy phone', 'google-pixel': 'Google Pixel phone', 'other-android': 'Android phone' };
export const typeOne = (id: string): string => ONE[id] ?? 'device';
/** A model with no current price: said the same way on every page and in the app. */
export const noPriceText = (name: string): string => `There is no online price for the ${name} right now. Send us the details below and a person replies with an offer.`;

export const howItWorks = (s: SiteFacts) => [
  { title: 'Enter device details', text: 'Use the estimator to enter your device type, model, storage and condition.' },
  { title: 'Get an instant quote', text: `See a real quote from our price table at once, held for ${s.quote_valid_days} days. No signup needed.` },
  { title: s.dropoff_enabled ? 'Ship it or drop it off' : 'Ship it', text: `Mail your device with a prepaid label${s.dropoff_enabled ? ', or drop it off in person' : ''}. We inspect it and confirm the final offer.` },
  { title: 'Get paid', text: `Paid by ${s.payout_methods_text}, ${s.payout_time_text}.` }
];
export const whyUs = (s: SiteFacts) => [
  { title: 'Fast payment', text: `We pay you ${s.payout_time_text}.` },
  { title: 'Fair market offers', text: 'Our offers come from a price table we review every week, based on current resale values.' },
  { title: 'We buy damaged too', text: 'Cracked screen? Not working fully? We still make an offer at the broken or cracked price.' },
  { title: 'Local or by mail', text: `${s.site_area}: local service. Anywhere else in Canada: mail it in with a prepaid label.` },
  { title: 'Safe and secure', text: 'A registered business. You get a receipt, and every device is wiped before it is resold.' },
  { title: 'No listing hassle', text: 'Skip the marketplace listings. Sell in minutes without meeting strangers.' }
];
export const faqs = (s: SiteFacts) => [
  { question: 'How quickly will I receive an offer?', answer: `The estimator gives you a quote right away. After you send the sell request, we confirm your offer ${s.reply_time_text} during business hours.` },
  { question: 'How do I get paid?', answer: `We pay by ${s.payout_methods_text}, ${s.payout_time_text}.` },
  { question: 'What devices do you buy?', answer: 'We buy iPhones, Samsung Galaxy and Google Pixel phones, some other Android phones, iPads and MacBooks. We do not buy smartwatches or earbuds at the moment. If you are unsure, send us a message.' },
  { question: 'Do you buy damaged or cracked phones?', answer: 'Yes. We buy devices in every condition, including cracked screens and devices that do not fully work. The offer reflects the condition. A device with an activation lock still on cannot be bought.' },
  { question: 'Can I sell multiple phones at once?', answer: `Yes. For ${s.bulk_threshold} devices or more, use the business section for one bulk quote.` },
  { question: 'Do you serve areas outside Toronto?', answer: `We serve ${s.site_area} locally. Anywhere else in Canada, you can mail your device with a prepaid label.` },
  { question: 'How does the bulk process work for a business?', answer: 'Send the bulk enquiry form. We ask for your device list, send one offer for the lot, arrange collection, inspect every device and send one payment with a statement.' },
  { question: 'Is my data safe?', answer: 'Every device is fully wiped before it is resold. We recommend a factory reset before you send it, and we wipe it again when it arrives.' }
];
/** The questions of the /faq page (the website, the phone app, llms.txt and the chat): the home page's eight, then the rest.
 *  Every rule here is one we hold: the terms of use (0007), the four declarations a seller signs, the IMEI check that holds a
 *  payout (0015, 0038), and the steps on the sale page (features/seller/next-step.ts). We state no cover we do not have. */
export const faqPage = (s: SiteFacts) => [...faqs(s),
  { question: 'What if the device is not in the condition I chose?', answer: 'After inspection we confirm the final offer. If the condition differs from what you chose, we send a new offer first. You accept it, or we return the device at no cost to you.' },
  { question: 'Do I need to remove my accounts first?', answer: 'Yes. Turn off Find My (iPhone, iPad, Mac) or remove your Google account (Android), then factory reset. A device with an activation lock still on cannot be bought.' },
  { question: 'How long is my quote held?', answer: `Your quote is held for ${s.quote_valid_days} days from the moment you see it, so you have time to ship or drop the device off.` },
  { question: 'Do you buy a carrier locked phone?', answer: 'Yes. A carrier locked device is offered a little less than an unlocked one. Choose Carrier locked in the estimator to see the price.' },
  { question: 'Do you buy a blacklisted, lost or stolen phone?', answer: 'No. When you sell, you confirm that the device is not reported lost or stolen, and is not under a payment plan that blocks its sale. We check the IMEI after the phone arrives. If it is flagged, we pay nothing until that is cleared. To find your IMEI, dial *#06#, then ask your carrier if the phone is clear.' },
  { question: 'Is my parcel insured?', answer: 'Our terms do not include parcel insurance. The prepaid label has a tracking number, so you can follow the parcel. Pad the device well, ask the carrier for a receipt, and write to us if the tracking stops moving. Once the device is in our care, our terms of use limit what we owe for it to the offer amount.' },
  { question: 'What should I put in the box?', answer: 'The device, well padded, and the packing slip from your sale page. If your offer lists the original box or charger, send those too. Before you pack, back up, sign out of your accounts, erase the device, and take out the SIM card and any memory card.' }
];
const ASKED = { paid: 'How do I get paid?', accounts: 'Do I need to remove my accounts first?', blacklist: 'Do you buy a blacklisted, lost or stolen phone?', insured: 'Is my parcel insured?', box: 'What should I put in the box?', damaged: 'Do you buy damaged or cracked phones?', locked: 'Do you buy a carrier locked phone?', differs: 'What if the device is not in the condition I chose?' } as const;
/** One answer of the page by its topic, so a page or the chat never keeps a second wording of it. */
export const faqAnswer = (s: SiteFacts, topic: keyof typeof ASKED): string => faqPage(s).find((f) => f.question === ASKED[topic])!.answer;
export const businessBenefits = (s: SiteFacts) => [
  `From ${s.bulk_min_devices} devices to 500 or more`, 'Simple agreement and one statement that lists every device', 'One payment for the whole lot',
  `Courier pickup from ${s.bulk_pickup_min_devices} devices`, 'Offices, retail, healthcare, construction and schools'
];
