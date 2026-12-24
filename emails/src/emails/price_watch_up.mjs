import { hero, figure, price, when, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'price_watch_up', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'The price of a device a person asked us to watch went up by the amount in settings or more. One email for all of their devices, then quiet days.', timing: 'Within minutes, never at night',
  subject: 'Price up to {{new_price}}: {{device_name}}',
  preheader: 'It was {{old_price}} when we last told you.',
  footer: 'You are receiving this because you asked us to email you when this price goes up. The link above stops it.',
  body: [
    hero('Price alert', 'The price you watch went up', 'You asked us to tell you when it does.'),
    figure('We now pay', '{{new_price}}', 'For your {{device_name}}. It was {{old_price}}.'),
    when('has_more', [price({ each: 'price_rows', rows: [] })]),
    button('Get this price', '@worth_price'),
    small('Prices change, so this one can move again. It is held for you once you get a quote. We wait some days before we email you about a price again.'),
    small('Do not need this any more? [Stop or change your price alerts](@price_alerts).'),
  ],
};
