import { hero, notice, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'request_needs_info', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Sales press Ask for a detail on a request.', timing: 'At once',
  subject: 'One question about your {{device_name}}',
  preheader: 'Reply to this email and we go on.',
  body: [
    hero('Your request', '{{first_name}}, we need one more detail', 'Then we can go on with your {{device_name}}.'),
    notice('info', 'Our question', '{{question}}'),
    p('Reply to this email with your answer.'),
    button('See my request', '@my_request'),
  ],
};
