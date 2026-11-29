import { hero, p, facts, steps } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'bulk_enquiry_received', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A business sends the bulk enquiry form.', timing: 'At once',
  subject: 'We got your bulk enquiry for {{company_name}}',
  preheader: 'A person from our bulk desk replies with next steps.',
  body: [
    hero('Bulk enquiry received', 'Thanks, {{first_name}}. We have your enquiry.', 'Our bulk desk replies {{reply_time}}.'),
    facts(['Company', '{{company_name}}'], ['Devices', '{{device_count}}', 'device_count'], ['Device types', '{{device_types}}', 'device_types']),
    steps(['We ask for your device list', 'Models, storage sizes and condition, as a list or a spreadsheet.'], ['We send one offer for the lot', 'Each device is priced from our price table.'], ['We collect, inspect and pay', 'You get one payment and a statement that lists every device.']),
    p('You can reply to this email with your device list at any time.'),
  ],
};
