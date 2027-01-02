import { hero, rows, button, when, p, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'shop_new_devices', audience: 'seller', category: 'marketing', from: FROM.sales, digest: false, home: 'shop',
  trigger: 'New devices are for sale in the shop, of a kind this person asked to hear about.', timing: 'At most once a day, from the hour in Settings, never at night',
  subject: 'New in the shop: {{news_first}}',
  preheader: '{{news_count}} since our last email.',
  footer: 'You are receiving this because you asked our shop to email you about new devices.',
  body: [
    hero('New in the shop', '{{news_count}}', 'You asked to hear about: {{kinds_line}}.'),
    rows('news_rows', '{{title}}', '{{meta}}', '@shop_item'),
    when('has_more', [p('And {{more_count}} more. See them all in the shop.')]),
    button('See the shop', '@shop'),
    small('Prices are in Canadian dollars. There is one of each, so a device can be sold before you open this email.'),
  ],
};
