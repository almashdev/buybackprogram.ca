import type { Deck } from '@almash/kit/learn';

// The investor deck's slides (kit learn): see docs/kit/guides-academy-deck.md in the platform repo. Every figure names
// its source (the handoff pack, the build plan or the price table seed); traction and financials stay "to confirm"
// until real numbers exist. Never a number, review or price that cannot be traced.
export const deck: Deck = {
  business: 'BuyBack Program',
  title: 'BuyBack Program: investor deck',
  asOf: '2026-11-14',
  slides: [
    { kind: 'title', title: 'BuyBack Program', subtitle: 'Sell your used phone, tablet or laptop for a fair price, paid by Interac e-Transfer.' },
    { kind: 'points', title: 'The problem', points: [
      'Selling a used device on a marketplace means listings, no-shows and strangers at the door.',
      'Trade-in programs tie the value to a new purchase.',
      'Businesses replacing a fleet of phones have no simple way to sell them all at once.'
    ] },
    { kind: 'points', title: 'Our answer', points: [
      'An instant quote from a public price table, held for a set number of days.',
      'One offer, a signed bill of sale, a prepaid label or a drop-off.',
      'Every device inspected against the seller answers, with a final offer when the grade differs.',
      'Payout by Interac e-Transfer, with the promise shown on every page.'
    ] },
    { kind: 'points', title: 'The product today', points: [
      'Public site: estimator, model price pages, sell request and bulk enquiry forms.',
      'Seller portal: private sale link, e-signed bill of sale, packing slip, ID upload, payout history.',
      'Staff portal by role: Sales leads and offers, Intake receiving and inspection, Finance ID checks and the payout ledger.',
      'Admin: settings without a deploy, payout approvals, search pages, site health, staff training.'
    ], note: 'Built on the shared Almash platform: own database, single sign-on for staff, shared phone line.' },
    { kind: 'figures', title: 'What we buy', figures: [
      { label: 'Device types priced', value: '6', source: 'docs/handoff/EXISTING.md, estimator catalogue' },
      { label: 'Models in the seed price table', value: '70', source: 'docs/handoff/EXISTING.md, estimator catalogue' },
      { label: 'Condition grades', value: '4', source: 'docs/handoff/OPEN_QUESTIONS.md, question 5' }
    ] },
    { kind: 'points', title: 'Revenue model', points: [
      'We buy devices at the offer in our price table and settle the final price at inspection.',
      'Business sellers sell a fleet in one deal with one payout statement.',
      'How bought devices are resold, and at what margin: to confirm.'
    ] },
    { kind: 'figures', title: 'Market and search reach', figures: [
      { label: 'Search page addresses the site can answer in Canada', value: '11.93 million', source: 'docs/handoff/SEO_PAGES.md, header table' },
      { label: 'Of them in Ontario', value: '4.59 million', source: 'docs/handoff/SEO_PAGES.md, header table' },
      { label: 'Launch sitemap', value: '19,428 pages', source: 'docs/handoff/SEO_PAGES.md, launch slice' }
    ], note: 'A page enters search only when it carries facts of its own, so the indexed set grows with real sales.' },
    { kind: 'figures', title: 'Traction', figures: [
      { label: 'Devices bought', value: 'to confirm', source: 'Staff portal, Sales, once live' },
      { label: 'Sellers paid', value: 'to confirm', source: 'Staff portal, Payouts, once live' }
    ], note: 'The old site showed stats with no source; they were removed and come back only from closed sales.' },
    { kind: 'points', title: 'Operations', points: [
      'Mail-in anywhere in Canada with a prepaid label; drop-off in Ontario.',
      'Intake receives every device by its code, grades it, checks the IMEI and records photos.',
      'Finance checks the seller ID, sends the e-Transfer and reconciles each day; large payouts need a second person.',
      'Staff learn each role in the academy before working alone.'
    ] },
    { kind: 'points', title: 'Roadmap', points: [
      'Apps for iOS and Android, with push notices for every step of a sale.',
      'Bulk business deals: device list import, bulk agreement, courier pickup, payout statement.',
      'Reviews, campaigns and referral partners.',
      'Stolen and locked device checks, data retention, and more brands by data entry.'
    ], note: 'From docs/handoff/BUILD_PLAN.md, releases R2A, R3 and R4.' },
    { kind: 'text', title: 'The ask', body: 'The amount, its use and the terms are to confirm with the owner before this deck is shared.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
