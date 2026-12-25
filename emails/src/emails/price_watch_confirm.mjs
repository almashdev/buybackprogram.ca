import { hero, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'price_watch_confirm', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Somebody asked for a price alert with an email address that has not started one before. At most once a day.', timing: 'At once',
  subject: 'Start your price alert: {{device_name}}',
  preheader: 'One tap, and we tell you when the price goes up.',
  footer: 'You are receiving this because this address was typed in our price alert form. Without your answer nothing more is sent.',
  body: [
    hero('Price alert', 'One tap to start it', 'You asked us to email you when the price of your {{device_name}} goes up.'),
    button('Start my price alert', '@price_alerts_start'),
    small('Did you not ask for this? Do nothing. The request ends by itself after a week.'),
  ],
};
