import { hero, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'call_booked', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A lead books a call, or Sales book one for them.', timing: 'At once, with a calendar invite. Never after the call starts',
  subject: 'Your call is booked: {{call_when}}',
  preheader: 'We call you. The calendar invite is attached.',
  body: [
    hero('Call booked', 'We call you on {{call_when}}', 'Hi {{first_name}}, {{call_with}} from our team calls you. You do not have to do anything.'),
    facts(['When', '{{call_when}}, Toronto time'], ['How long', 'About {{call_minutes}} minutes'], ['Who calls', '{{call_with}}'], ['We call', 'The number you gave us, ending in {{phone_end}}']),
    button('Move or cancel the call', '@call'),
    small('The invite for your calendar is attached. Helpful to have at hand: the models, how many of each, and their condition.'),
  ],
};
