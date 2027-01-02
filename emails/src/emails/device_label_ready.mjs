import { hero, small, facts, button, list, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'device_label_ready', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Intake record the prepaid label for an accepted sale.', timing: 'At once',
  subject: 'Your prepaid label for sale {{sale_code}}',
  preheader: 'Pack your device and hand it to the carrier.',
  body: [
    hero('Label ready', 'Your prepaid label is ready', 'Shipping is on us.'),
    facts(['Carrier', '{{carrier}}'], ['Tracking number', '{{tracking}}'], ['Sale', '{{sale_code}}']),
    button('Open my sale and the packing slip', '@sale'),
    list('Back up, then sign out of your accounts and switch off any activation lock.', 'Erase the device and take out the SIM card.', 'Pad it well and put the packing slip in the box.'),
    when('dropoff_cancelled', [small('Your drop-off on {{dropoff_time}} is cancelled. The attached file takes it out of your calendar.')]),
    small('A device with an activation lock still on cannot be bought, and would be sent back to you.'),
  ],
};
