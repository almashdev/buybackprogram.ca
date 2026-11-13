import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_sell_request_waiting', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A lead is unclaimed after the unassigned setting (minutes).', timing: 'Once per lead',
  subject: 'A lead is still unclaimed',
  preheader: 'Open the lead to claim it.',
  body: [
    hero('Lead waiting', 'Nobody has claimed this lead yet', 'It has waited {{waiting_minutes}} minutes.'),
    facts(['Lead', '{{lead_summary}}'], ['Device', '{{device_name}}', 'device_name'], ['Quote', '{{quote_price}}', 'quote_price'], ['Company', '{{company_name}}', 'company_name'], ['Devices', '{{device_count}}', 'device_count'], ['Intent', '{{intent_level}}', 'intent_level'], ['Came from', '{{source}}', 'source']),
    button('Open the lead', '@staff_lead'),
  ],
};
