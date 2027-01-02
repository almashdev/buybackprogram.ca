import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_call_booked', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A lead books a call with this person, or a lead with a call is given to them.', timing: 'At once. Not for what the person did themselves',
  subject: '{{what}}',
  preheader: 'Open the lead to get ready.',
  body: [
    hero('Booked call', '{{call_when}}', 'You call {{lead_name}} at this time.'),
    facts(['Who', '{{lead_name}}'], ['Company', '{{company_name}}', 'company_name'], ['When', '{{call_when}}'], ['How long', '{{call_minutes}} minutes'], ['They wrote', '{{call_note}}', 'call_note']),
    button('Open the lead', '@staff_lead'),
  ],
};
