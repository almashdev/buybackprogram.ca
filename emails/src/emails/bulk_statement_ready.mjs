import { hero, small, figure, button, facts } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'bulk_statement_ready', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Finance send the payout for a bulk deal.', timing: 'At once',
  subject: 'Statement for sale {{sale_code}}: {{amount}} paid',
  preheader: 'Every device, its final price and its erasure record.',
  body: [
    hero('Statement', '{{first_name}}, your statement for {{company_name}} is ready', 'Thank you for selling your devices to us.'),
    figure('Paid to you', '{{amount}}', 'For sale {{sale_code}}.'),
    facts(['Devices bought', '{{device_count}}'], ['Not in the shipment', '{{missing_count}}', 'missing_count']),
    button('Download the statement (PDF)', '@sale_statement'),
    small('The statement lists every device on your list: the price offered, the price paid, the reason for any change and the date we erased it. Keep it for your asset records.'),
  ],
};
