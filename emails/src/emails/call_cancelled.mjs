import { hero, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'call_cancelled', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A booked call is cancelled, by the lead or by Sales.', timing: 'At once, with a cancellation for the calendar. Never after the time of the call',
  subject: 'Your call of {{call_when}} is cancelled',
  preheader: 'Pick another time when it suits you.',
  body: [
    hero('Call cancelled', 'Your call of {{call_when}} is off', 'Hi {{first_name}}, we do not call you at that time.'),
    button('Pick another time', '@call'),
    small('Would you rather write? Reply to this email.'),
  ],
};
