import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2026-12-25-locked', date: '2026-12-25', summary: 'A carrier-locked phone has one price everywhere.',
    items: [
      'An offer for a carrier-locked phone with no valid quote now takes the locked price, the same as on our site. A quote that still holds is paid as shown.',
      'The agents follow stricter rules. The Sales agent sends an offer only when our quote or price table gives that exact amount.'
    ] },
  { release: 'p2026-12-24-agents', date: '2026-12-24', summary: 'Each staff role has its own assistant, once an Admin switches it on.',
    items: [
      'Agents (in the menu) says if the agent of your role is on. Ask it for help there and read what it did.',
      'An agent answers from our records and never sends a payout. It opens a To do when a person must act.',
      'When you answer a seller on a sale, its To do closes by itself.'
    ] },
  { release: 'p2026-12-19-ports', date: '2026-12-19', summary: 'The chat answers a payment or legal question at once.',
    items: [
      'A chat question about a payment or a legal matter gets a fixed answer at once, and a person still takes over.',
      'A form that takes an email warns when it is an Apple Hide My Email address, which may not get our messages.'
    ] },
  { release: 'p2026-12-19-market', date: '2026-12-19', summary: 'Market prices shows what used iPhones sell for.',
    items: [
      'Market prices (Sales menu, and Admin menu) shows the market median, the offer and listing price and the price in the table for each iPhone.',
      'Pin a table price to stop the daily job changing it, or unpin it to follow the market.',
      'Add a price you saw on Marketplace with Add a Marketplace sample. The daily job also reads Kijiji.',
      'The same page is in the phone app.'
    ] },
  { release: 'p2026-12-05', date: '2026-12-05', summary: 'The staff portal has new desks and a faster way around.',
    items: [
      'Press / or Ctrl+K to search any page, from the site or the portal.',
      'Unanswered shows every lead and chat still waiting for a reply, oldest first, late ones marked.',
      'Reviews: ratings after a payout, with an alert for a low one.',
      'The chat assistant and the staff assistant now run on our own server model.',
      'Report a bug is at the top of every page; your reports are under Bug reports.'
    ] }
];
