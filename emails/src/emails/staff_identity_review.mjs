import { hero, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_identity_review', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller uploads an ID.', timing: 'At once, at most once a day per seller',
  subject: 'An ID is waiting for review',
  preheader: 'One screen: compare the name, approve or reject.',
  body: [
    hero('ID review', 'A seller ID is waiting', 'Sale {{sale_code}}. The payout stays blocked until the ID is approved.'),
    button('Open the ID queue', '@staff_identity'),
  ],
};
