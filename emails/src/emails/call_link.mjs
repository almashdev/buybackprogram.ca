import { hero, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'call_link', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Sales send a lead the link to pick a time for a call.', timing: 'At once, not twice in ten minutes',
  subject: 'Pick a time for a call with {{call_with}}',
  preheader: 'Choose a day and a time. We call you.',
  body: [
    hero('Talk to us', 'When should we call you?', 'Hi {{first_name}}, pick a time that suits you and {{call_with}} calls you. It takes about {{call_minutes}} minutes.'),
    button('Pick a time', '@call'),
    small('Would you rather write? Reply to this email.'),
  ],
};
