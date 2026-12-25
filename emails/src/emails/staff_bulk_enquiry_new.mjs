import { hero, facts, price, when, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_bulk_enquiry_new', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A bulk enquiry is saved.', timing: 'At once',
  subject: 'New bulk enquiry: {{company_name}}',
  preheader: 'Open the lead to claim it.',
  body: [
    hero('New bulk enquiry', 'A business wants to sell devices', 'First reply target: {{first_reply_minutes}} minutes.'),
    facts(['Lead', '{{lead_summary}}'], ['Device', '{{device_name}}', 'device_name'], ['Quote', '{{quote_price}}', 'quote_price'], ['Company', '{{company_name}}', 'company_name'], ['Devices', '{{device_count}}', 'device_count'], ['Intent', '{{intent_level}}', 'intent_level'], ['Came from', '{{source}}', 'source']),
    when('has_list', [price({ each: 'device_rows', total: ['Total quoted', '{{list_total}}'] })]),
    button('Open the lead', '@staff_lead'),
  ],
};
