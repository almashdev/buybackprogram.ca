import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_contact_new', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A contact form message is saved.', timing: 'At once',
  subject: 'New message from the contact form',
  preheader: 'Open the lead to claim it.',
  body: [
    hero('New message', 'A visitor sent a message', 'First reply target: {{first_reply_minutes}} minutes.'),
    facts(['Lead', '{{lead_summary}}'], ['Device', '{{device_name}}', 'device_name'], ['Quote', '{{quote_price}}', 'quote_price'], ['Company', '{{company_name}}', 'company_name'], ['Devices', '{{device_count}}', 'device_count'], ['Intent', '{{intent_level}}', 'intent_level'], ['Came from', '{{source}}', 'source']),
    button('Open the lead', '@staff_lead'),
  ],
};
