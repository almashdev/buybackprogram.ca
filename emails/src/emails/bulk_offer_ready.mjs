import { hero, small, figure, button, steps } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'bulk_offer_ready', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Sales send the bulk offer for a company device list.', timing: 'At once',
  subject: 'Your offer for {{device_count}} devices: {{offer_price}}',
  preheader: 'One price for the whole list, held until {{offer_valid_until}}.',
  body: [
    hero('Bulk offer ready', '{{first_name}}, here is our offer for {{company_name}}', 'One price for every device on your list, priced from our price table.'),
    figure('Our offer', '{{offer_price}}', 'For {{device_count}} devices. Held until {{offer_valid_until}}.'),
    button('See the list and accept', '@sale'),
    steps(['Accept and sign', 'The signer types their name and role and accepts the bulk sale agreement on one page.'], ['We collect', '{{route_label}}. We book it as soon as you sign.'], ['Count, check and pay', 'We count and inspect every device, then pay you {{payout_time}} and send one statement for the lot.']),
    small('Each device is priced from the condition on your list. A device that differs when we inspect it is repriced, and you can accept the final offer or have the devices returned at no cost.'),
  ],
};
