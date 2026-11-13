import { hero, button, notice } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'seller_staff_message', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff write to the seller from the sale page.', timing: 'At once',
  subject: 'A message about your sale {{sale_code}}',
  preheader: '{{staff_first_name}} wrote to you.',
  body: [
    hero('Message', '{{staff_first_name}} wrote to you', 'About sale {{sale_code}}: your {{device_name}}.'),
    notice('info', 'Message', '{{message}}'),
    button('Reply on my sale page', '@sale'),
  ],
};
