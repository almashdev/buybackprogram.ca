import { hero, notice, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'request_declined', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Sales press We cannot buy it on a request.', timing: 'At once',
  subject: 'About your {{device_name}}: we cannot buy it',
  preheader: 'The reason, and what you can do next.',
  body: [
    hero('Your request', '{{first_name}}, we cannot buy your {{device_name}}', 'Thank you for asking us. We looked at your request, and this one is not for us.'),
    notice('info', 'Why', '{{reason}}'),
    p('Have another phone, tablet or laptop? See what we pay for it in a few seconds.'),
    button('Price another device', '@estimator'),
    small('Is something in your request not right? Reply to this email and we look again.'),
  ],
};
