import type { DeckUpdate } from '@almash/kit/learn';

// What each release added, written for an investor: the investor portal and the investor deck. By hand, because the notes in
// docs/releases are for the people who build it (file names, version numbers). Nothing here is open to the public yet: the
// words are "built and tested", never "live", until the site is. investor-news.test.ts keeps build words out.
export const investorNews: DeckUpdate[] = [
  { id: 'jan-2', title: 'Companies book a call with Sales', date: '2027-01-02', summary: 'Built and tested. A company with many devices reaches a person at a time that suits it.', points: [
    'A company picks an available time on the site, gets a calendar invite and a reminder, and can move or cancel the call.',
    'The team sets its own hours, sees the calls of the day and saves how each one went.'] },
  { id: 'dec-25', title: 'Several devices in one sale, and proof of erasure', date: '2026-12-25', summary: 'Built and tested. More from each seller, with less work for the team.', points: [
    'A seller puts all their devices in one quote and gets one offer.',
    'A seller who is not ready yet can ask to be told when we pay more for their device.',
    'Every seller gets a certificate that says how their device was erased. Anyone can check its code.',
    'The phone app covers the seller and every staff role, with layouts for phones, tablets and folding phones.',
    'Staff find any sale, person or device from one search box.'] },
  { id: 'dec-24', title: 'An assistant for every staff role', date: '2026-12-24', summary: 'Built and tested. Each assistant stays off until a person switches it on.', points: [
    'Each staff role has an assistant for ordinary work, such as answering a seller who has waited.',
    'An assistant never sends a payout, approves an ID or changes what we pay. People do that.',
    'The team sees visitors, leads and sales on one map, and how each seller found us.'] },
  { id: 'nov-20', title: 'Fair inspections, with evidence', date: '2026-11-20', summary: 'Built and tested. A seller sees why an offer changed.', points: [
    'Every phone goes through the same checklist, with photos of each fault.',
    'A lower offer needs its evidence, and the seller signs before we pay.',
    'A seller can test their own phone first, so there are fewer surprises.',
    'A device reported stolen or still locked is held and never paid.'] },
  { id: 'nov-15', title: 'Business deals, reviews and partners', date: '2026-11-15', summary: 'Built and tested. New ways to reach sellers.', points: [
    'A company sells a whole fleet with one list, one offer and one statement.',
    'Paid sellers are asked for a review, and each review is published as written.',
    'Partners earn a commission for each device they send us.',
    'Devices we bought can be sold again in our own shop.'] },
  { id: 'nov-14', title: 'From a quote to a paid seller', date: '2026-11-14', summary: 'Built and tested. The first full sale, online.', points: [
    'A seller gets a quote in seconds and signs the bill of sale online.',
    'The team receives, inspects and pays from one portal, each person in their own role.',
    'A large payout needs a second person.'] }
];
