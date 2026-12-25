import { hero, p, facts, price, small, when, steps } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'bulk_enquiry_received', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A business sends the bulk enquiry form.', timing: 'At once',
  subject: 'We got your bulk enquiry for {{company_name}}',
  preheader: 'A person from our bulk desk replies with next steps.',
  body: [
    hero('Bulk enquiry received', 'Thanks, {{first_name}}. We have your enquiry.', 'Our bulk desk replies {{reply_time}}.'),
    facts(['Company', '{{company_name}}'], ['Devices', '{{device_count}}', 'device_count'], ['Device types', '{{device_types}}', 'device_types']),
    when('has_list', [
      price({ each: 'device_rows', total: ['Total today', '{{list_total}}'] }),
      when('has_ask', [small('"Ask us" means we have no current price for that device. A person prices it for you; it is not in the total.')]),
    ]),
    steps(['We check your device list', 'Models, storage sizes and condition. A spreadsheet works too.'], ['We send one offer for the lot', 'Each device is priced from our price table.'], ['We collect, inspect and pay', 'You get one payment and a statement that lists every device.']),
    p('You can reply to this email with your device list, or a change to it, at any time.'),
  ],
};
