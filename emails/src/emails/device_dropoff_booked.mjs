import { hero, small, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'device_dropoff_booked', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff book a drop-off time for an accepted sale.', timing: 'At once',
  subject: 'Your drop-off is booked: {{dropoff_time}}',
  preheader: 'Where to come and what to bring.',
  body: [
    hero('Drop-off booked', 'See you on {{dropoff_time}}', 'Sale {{sale_code}}: your {{device_name}}.'),
    facts(['When', '{{dropoff_time}}'], ['Where', '{{dropoff_address}}'], ['Bring', 'The device and a piece of government photo ID']),
    button('Open my sale', '@sale'),
    small('Need another time? Reply to this email.'),
  ],
};
