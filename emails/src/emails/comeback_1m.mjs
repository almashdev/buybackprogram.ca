import { hero, figure, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'comeback_1m', audience: 'seller', category: 'marketing', from: FROM.sales, digest: false,
  trigger: 'A month after a quote that did not become a sale, when the person may get marketing email. The last one.', timing: 'Daily job',
  subject: 'Your {{device_name}} is worth {{quote_price}} today',
  preheader: 'The last note from us about this quote.',
  body: [
    hero('Your quote', '{{first_name}}, a last word on your {{device_name}}', 'If it is still in a drawer, it is still worth money.'),
    figure('Today\'s price', '{{quote_price}}', '{{device_name}} {{storage}}, {{condition_label}}.'),
    button('Get my offer', '@worth_model'),
  ],
};
