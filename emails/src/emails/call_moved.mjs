import { hero, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'call_moved', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A booked call gets another time, by the lead or by Sales.', timing: 'At once, with the updated calendar invite. Never after the call starts',
  subject: 'Your call has a new time: {{call_when}}',
  preheader: 'The calendar invite is updated.',
  body: [
    hero('New time', 'We call you on {{call_when}}', 'Hi {{first_name}}, your call has a new time.'),
    facts(['When', '{{call_when}}, Toronto time'], ['How long', 'About {{call_minutes}} minutes'], ['Who calls', '{{call_with}}'], ['We call', 'The number you gave us, ending in {{phone_end}}']),
    button('Move or cancel the call', '@call'),
    small('The updated invite is attached, so your calendar changes with it.'),
  ],
};
