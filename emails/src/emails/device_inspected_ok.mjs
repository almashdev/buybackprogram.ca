import { hero, small, figure, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'device_inspected_ok', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'The inspection confirms the offered price.', timing: 'At once',
  subject: 'Inspection done: {{final_price}} confirmed',
  preheader: 'Your payout is next.',
  body: [
    hero('Inspection done', 'Your offer is confirmed', 'Your {{device_name}} matches what you described.'),
    figure('You get', '{{final_price}}', 'Paid {{payout_time}}.'),
    button('Follow my sale', '@sale'),
    small('If we still need a photo of your ID, your sale page says so. Nothing is paid before that step.'),
  ],
};
