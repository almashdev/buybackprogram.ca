import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_intake_records', audience: 'staff_intake', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A received device still has no device test, inspection photos, IMEI check or erased record after the hours in settings.', timing: 'Once a day between 9 am and 8 pm: two days to the person who did the work, then to the Admins',
  subject: 'Records missing on {{sale_code}}',
  preheader: 'Add {{missing}}.',
  body: [
    hero('Records', 'Something is still missing', 'Add it on the sale page. This stops by itself once it is there.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Missing', '{{missing}}'], ['Who worked on it', '{{person}}']),
    button('Open the sale', '@staff_sale'),
  ],
};
