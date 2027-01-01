import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'sell_again', audience: 'seller', category: 'marketing', from: FROM.sales, digest: false,
  trigger: 'Some weeks after a payout (setting), when the person may get marketing email and has not come back by themselves.', timing: 'Once for a sale, at most once in half a year',
  subject: 'Another device in a drawer, {{first_name}}?',
  preheader: 'See what it is worth in a few seconds.',
  body: [
    hero('Sell again', 'Thank you for selling us your {{device_name}}', 'Is there another phone, tablet or laptop you no longer use?'),
    p('The steps are the same as last time: a price in a few seconds, a prepaid label, and your money after the inspection.'),
    button('See what it is worth', '@estimator'),
  ],
};
