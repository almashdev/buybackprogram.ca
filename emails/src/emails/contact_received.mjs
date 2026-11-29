import { hero, p } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'contact_received', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A visitor sends the contact form.', timing: 'At once',
  subject: 'We got your message',
  preheader: 'A person replies soon.',
  body: [
    hero('Message received', 'Thanks, {{first_name}}. We have your message.', 'We reply {{reply_time}}.'),
    p('You can reply to this email if you want to add anything.'),
  ],
};
