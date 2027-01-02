import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'call_soon', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A booked call is a day away, and again about an hour before it.', timing: 'Once each, only when it was booked well before. Never after the call starts',
  subject: 'Your call is on {{call_when}}',
  preheader: 'We call you. Keep your phone near you.',
  body: [
    hero('Your call', 'We call you on {{call_when}}', 'Hi {{first_name}}, {{call_with}} from our team calls you.'),
    facts(['When', '{{call_when}}, Toronto time'], ['How long', 'About {{call_minutes}} minutes'], ['Who calls', '{{call_with}}'], ['We call', 'The number you gave us, ending in {{phone_end}}']),
    button('Move or cancel the call', '@call'),
  ],
};
