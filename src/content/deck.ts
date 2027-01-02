import type { Deck } from '@almash/kit/learn';

// The investor deck's slides (kit learn): see docs/kit/guides-academy-deck.md in the platform repo. Every figure names
// its source (the handoff pack, the build plan or the price table seed); traction and financials stay "to confirm"
// until real numbers exist. Never a number, review or price that cannot be traced.
export const deck: Deck = {
  business: 'BuyBack Program',
  title: 'BuyBack Program: investor deck',
  asOf: '2027-01-02',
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
    { kind: 'points', title: 'What is built and tested', points: [
      'Public site: estimator for one or several devices, model price pages, price alerts, a live chat and a shop for devices we bought.',
      'Seller account: private sale link, e-signed bill of sale, packing slip, phone self-test, ID upload, payout history and a data-wipe certificate.',
      'Staff portal by role: Sales leads and offers, Intake receiving, device tests and grading, Finance ID checks, payouts and the books.',
      'Admin: settings without a deploy, payout approvals, search pages, site health, staff training.',
      'Business deals: device list, one offer, courier pickup and one payout statement.',
      'Sales tools: new leads in turns, booked calls, invoices, outreach to businesses, and one inbox for email, chat and texts.',
      'Money out: one weekly run with a second person to approve it, signed partner terms and monthly partner statements.',
      'A phone app for iPhone, iPad and Android that covers sellers and every staff role.'
    ], note: 'Not open to the public yet: the web address is still to be registered. Built on the shared Almash platform: own database, single sign-on for staff, shared phone line.' },
    { kind: 'figures', title: 'What we buy', figures: [
      { label: 'Device types priced', value: '6', source: 'Our own records' },
      { label: 'Models with a starting price', value: '72', source: 'Our own records' },
      { label: 'Newer models added, waiting for a first price', value: '70', source: 'Our own records' },
      { label: 'Condition grades', value: '4', source: 'Our own records' }
    ] },
    { kind: 'points', title: 'Revenue model', points: [
      'We buy devices at the offer in our price table and settle the final price at inspection.',
      'Business sellers sell a fleet in one deal with one payout statement.',
      'Bought devices can be sold again in our own shop. The margin: to confirm.'
    ] },
    { kind: 'figures', title: 'Market and search reach', figures: [
      { label: 'Page addresses the site can answer', value: 'about 168 million', source: 'Our own records' },
      { label: 'Of them offer pages for a place in Canada, ready for search while the price is current', value: 'about 3.2 million', source: 'Our own records' },
      { label: 'Canadian places covered', value: '2,133', source: 'Our own records' }
    ], note: 'Counted Dec 25. A page enters search only with a current price, so the set grows as more models are priced.' },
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
      'Register the web address and open the site to the public.',
      'Publish the phone app in the App Store and on Google Play.',
      'Price the newer models, so every model gets an instant quote.',
      'Connect an automatic check for stolen and unpaid devices. Until then our team records each check by hand.',
      'Switch on the assistant of each staff role, one at a time.'
    ], note: 'Business deals, reviews, campaigns, partners and the holds on stolen or locked devices are built and tested.' },
    { kind: 'text', title: 'The ask', body: 'The amount, its use and the terms are to confirm with the owner before this deck is shared.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
