import { hero, p, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'device_returned', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Intake ship a device back.', timing: 'At once',
  subject: 'Your {{device_name}} is on its way back',
  preheader: 'Tracking for your return.',
  body: [
    hero('Sent back', 'Your device has left our hands', 'Sale {{sale_code}}.'),
    facts(['Tracking number', '{{return_tracking}}', 'return_tracking']),
    button('Open my sale', '@sale'),
    p('Want to try again later? A new quote takes a few seconds.'),
  ],
};
