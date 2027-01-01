import { hero, facts, button, p, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'label_reminder', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A prepaid label went out and the device is not here some days later (setting).', timing: 'Twice at most for each label',
  subject: 'Your prepaid label for {{device_name}} is waiting',
  preheader: 'Pack it, put the label on and hand it to the carrier.',
  body: [
    hero('Your label', 'Ready to send your {{device_name}}?', 'Your device is not here yet, and your prepaid label still works.'),
    facts(['Carrier', '{{carrier}}'], ['Tracking number', '{{tracking}}'], ['Sale', '{{sale_code}}']),
    button('Open my sale and the label', '@sale'),
    p('Already mailed it? Then there is nothing more to do. We write as soon as it arrives.'),
    small('Is something in the way, or did you change your mind? Reply to this email, or cancel the sale on its page.'),
  ],
};
