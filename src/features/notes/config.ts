// REQ-085: the quiet blog at /notes (kit @almash/kit/blog). BuyBack Program's part: who writes, what about, which facts, which businesses a post may link.
// The selling side only: nothing here mentions buying devices from BuyBack, the shop or resale (REQ-082).
import type { BlogConfig } from '@almash/kit/blog';

export const NOTES_PATH = '/notes';

export const NOTES: BlogConfig = {
  brandSlug: 'buyback', brandName: 'BuyBack Program', origin: 'https://buybackprogram.ca', basePath: NOTES_PATH, cadenceDays: 3, maxLinks: 1,
  bannedTerms: ['the shop', 'refurbished', 'buy a phone from', 'buy a device from', 'stripe', 'helcim'],
  personas: [
    { id: 'intake', byline: 'BuyBack Program, from the intake desk', voice: 'Calm and careful, like the person who opens the parcels. Explains what happens to a device step by step, with small practical tips and no hype.' },
    { id: 'bench', byline: 'The BuyBack Program inspection bench', voice: 'Dry and observant, like someone who has looked at ten thousand scratches. Plain about what matters and what does not.' }
  ],
  targets: [
    { key: 'ajar', name: 'Ajar', url: 'https://ajar.rent/', topics: ['renting'], anchors: ['a marketplace where people rent things to each other', 'renting from someone nearby', 'ajar.rent'] }
  ],
  topics: [
    { id: 'sell-steps', title: 'How selling a phone works', brief: 'The steps from an estimate to a payout.', tags: ['selling'],
      facts: ['BuyBack Program buys used phones, tablets and laptops in Canada.', 'The steps are: estimate, sell request, offer, accepted, label or drop-off, received, inspected, final offer accepted, paid out or the device returned.', 'The instant estimate comes from one price table, reviewed every week against current resale values.', 'The shipping label is prepaid.', 'A person inspects every device.', 'If the condition differs from what the seller chose, a new offer is sent before anything changes, and the device can be returned at no cost.', 'The seller gets a bill of sale for every device.'] },
    { id: 'grades', title: 'What the four condition grades mean', brief: 'Like new, Good, Fair and Broken, and how repricing works.', tags: ['grades'],
      facts: ['There are four grades: Like new, Good, Fair and Broken.', 'The price table has a row for each combination of model, storage and condition.', 'Every device is inspected by a person after it arrives.', 'If the condition differs, the final offer is repriced and the seller can accept it or have the device back at no cost.'] },
    { id: 'mail-in', title: 'Mailing your device in or dropping it off', brief: 'The prepaid label, packing and the paperwork.', tags: ['logistics'],
      facts: ['The label is prepaid and the mail-in route works anywhere in Canada.', 'Drop-off is offered where the local service area applies.', 'Every device received is wiped.', 'The seller gets a bill of sale for every device.', 'If the condition differs from the quote, a new offer is sent and the device can be returned at no cost.'] },
    { id: 'bulk-desk', title: 'Selling a batch of old office devices', brief: 'How the bulk desk works for organizations.', tags: ['business'],
      facts: ['Offices, schools, clinics and retailers can sell devices in bulk.', 'The bulk steps are: enquiry, device list, bulk offer, pickup, count and inspect, payout statement.', 'There is one offer for the lot, collection is arranged, and there is one payment and one statement.', 'Above a set quantity, collection is by courier pickup.', 'Every device received is wiped.'] },
    { id: 'sell-keep-rent', title: 'Sell, keep or rent a spare device', brief: 'Deciding what to do with a device you are not using.', tags: ['renting'],
      facts: ['The price table is reviewed every week against current resale values.', 'The price depends on model, storage and condition.', 'A quote commits the seller to nothing.', 'Ajar is a marketplace where people rent things to each other.'] }
  ]
};
