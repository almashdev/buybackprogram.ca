import { hero, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'shop_news_confirm', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false, home: 'shop',
  trigger: 'Somebody asked in the shop to hear of new devices, or chose other kinds. At most once a day.', timing: 'At once',
  subject: 'Start your emails about new devices',
  preheader: 'One tap, and we tell you what is new in the shop.',
  footer: 'You are receiving this because this address was typed in the form of our shop. Without your answer nothing more is sent.',
  body: [
    hero('New in the shop', 'One tap to start', 'You asked us to email you when new devices are in the shop: {{kinds_line}}.'),
    button('Start my emails', '@shop_news'),
    small('At most one email a day, and only when there is something new. Did you not ask for this? Do nothing. The request ends by itself after a week.'),
  ],
};
