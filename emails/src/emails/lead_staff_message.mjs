import { hero, notice, p } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'lead_staff_message', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Our team answers a question or a request a person sent through a form.', timing: 'At once',
  subject: 'Our answer to your message',
  preheader: 'We read your message and wrote back.',
  body: [
    hero('Our answer', 'Hi {{first_name}}, thanks for writing to us', 'Here is our answer.'),
    notice('info', 'Message', '{{message}}'),
    p('Reply to this email if you want to add anything.'),
  ],
};
