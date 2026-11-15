import { hero, figure, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'comeback_1w', audience: 'seller', category: 'marketing', from: FROM.sales, digest: false,
  trigger: 'A week after a quote that did not become a sale, when the person may get marketing email.', timing: 'Daily job',
  subject: 'Still have your {{device_name}}?',
  preheader: 'Today\'s price for it is {{quote_price}}.',
  body: [
    hero('Your quote', '{{first_name}}, still have your {{device_name}}?', 'Prices for used devices drop as newer models come out.'),
    figure('Today\'s price', '{{quote_price}}', '{{device_name}} {{storage}}, {{condition_label}}.'),
    button('Get my offer', '@worth_model'),
    small('The price comes from today\'s price table and is held for you once you request the offer.'),
  ],
};
