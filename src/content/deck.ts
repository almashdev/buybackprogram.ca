import type { Deck } from '@almash/kit/learn';

// The investor deck's slides (kit learn): see docs/kit/guides-academy-deck.md in the platform repo. Every figure names
// its source; never a number, review or price that cannot be traced. The slides below are placeholders.
export const deck: Deck = {
  business: 'BuyBack Program',
  title: 'BuyBack Program: investor deck',
  slides: [
    { kind: 'title', title: 'BuyBack Program', subtitle: 'The investor deck is being written.' },
    { kind: 'updates', title: 'Latest updates', count: 3 }
  ]
};
