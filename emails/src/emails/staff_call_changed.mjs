import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_call_changed', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A booked call is moved or cancelled by the lead or a colleague.', timing: 'At once. Not for what the person did themselves',
  subject: '{{what}}',
  preheader: 'Open the lead to see it.',
  body: [
    hero('Booked call', '{{what}}'),
    facts(['Who', '{{lead_name}}'], ['Company', '{{company_name}}', 'company_name'], ['When', '{{call_when}}'], ['How long', '{{call_minutes}} minutes'], ['They wrote', '{{call_note}}', 'call_note'], ['Reason', '{{reason}}', 'reason']),
    button('Open the lead', '@staff_lead'),
  ],
};
