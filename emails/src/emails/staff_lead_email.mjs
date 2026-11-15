import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_lead_email', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A person with an open lead emails one of our addresses.', timing: 'At once',
  subject: '{{first_name}} replied by email',
  preheader: 'The email is on the lead as a note.',
  body: [
    hero('Lead', '{{first_name}} replied by email', 'It is saved on the lead, so the whole story is in one place.'),
    p('"{{first_line}}"'),
    button('Open the lead', '@staff_lead'),
  ],
};
