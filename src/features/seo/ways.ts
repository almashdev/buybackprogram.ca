import type { SiteFacts } from '@/server/site';

// The general "where to sell your phone" table of /compare (docs/seo/keywords.md gap 6), for the website and the phone app.
// Our own terms come from settings; the other ways are described as what to ask, never a company or a figure.
export const WAYS_TITLE = 'Where to sell your phone in Canada';
export const WAYS_HEAD = ['', 'Selling to BuyBack Program', 'A trade-in', 'A private sale'];
export const ways = (s: Pick<SiteFacts, 'payout_methods_text' | 'payout_time_text' | 'dropoff_enabled' | 'quote_valid_days'>): string[][] => [
  ['What you get', 'Money, at the price on your model page', 'Usually a credit toward a new device', 'Whatever a buyer agrees to'],
  ['When you can sell', 'Any time, with or without buying something new', 'Usually only when you buy a new device', 'When a buyer turns up'],
  ['Payment', [s.payout_methods_text, s.payout_time_text].filter(Boolean).join(', '), 'Credit at the time of purchase', 'You arrange it with the buyer'],
  ['Your time', `A quote in seconds, held ${s.quote_valid_days} days, then a prepaid label${s.dropoff_enabled ? ' or a drop-off' : ''}`, 'A visit or a parcel, when you buy', 'Photos, a listing, questions, meeting strangers'],
  ['If something is wrong', 'A revised offer, or the device back at no cost', 'Ask before you hand it over', 'Disputes with the buyer are yours to settle'],
  ['Your data', 'We erase every device we buy', 'Ask how the device is erased', 'You erase it yourself and trust the buyer']
];
