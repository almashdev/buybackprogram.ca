import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'device_received', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Intake scan a device in.', timing: 'At once',
  subject: 'We have your {{device_name}}',
  preheader: 'Inspection is next.',
  body: [
    hero('Received', 'Your device arrived safely', 'Sale {{sale_code}}: your {{device_name}}.'),
    p('Inspection is next, usually within one business day. If the condition matches what you described, your payout follows. If it differs, we email you a revised offer with the reason and photos.'),
    button('Follow my sale', '@sale'),
  ],
};
