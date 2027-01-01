import { hero, facts, button, list, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'dropoff_reminder', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A booked drop-off is a day away (setting).', timing: 'Once for each booked time',
  subject: 'Reminder: your drop-off on {{dropoff_time}}',
  preheader: 'Where to come and what to bring.',
  body: [
    hero('Drop-off reminder', 'See you on {{dropoff_time}}', 'Sale {{sale_code}}: your {{device_name}}.'),
    facts(['When', '{{dropoff_time}}'], ['Where', '{{dropoff_address}}'], ['Bring', 'The device and a piece of government photo ID']),
    button('Open my sale', '@sale'),
    list('Back up, then sign out of your accounts and switch off any activation lock.', 'Erase the device and take out the SIM card.'),
    small('Need another time? Reply to this email.'),
  ],
};
