import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_dispute_due', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A dispute answer is due soon.', timing: 'Once, days before the date',
  subject: 'Dispute {{dispute_number}}: answer by {{respond_by}}',
  preheader: 'The pack is ready to send.',
  body: [
    hero('Disputes', 'Dispute {{dispute_number}} is due', 'The answer for {{amount}} is due by {{respond_by}}.'),
    p('The pack has the cover letter and every record. Check it, send it, then mark it submitted.'),
    button('Open the dispute', '@staff_dispute'),
  ],
};
