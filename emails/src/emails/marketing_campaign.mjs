import { hero, p, when, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'marketing_campaign', audience: 'seller', category: 'marketing', from: FROM.sales, digest: false,
  trigger: 'An Admin sends a campaign to everyone who may get marketing email, paced by the daily cap.', timing: 'Queued, paced by day',
  subject: '{{subject}}',
  preheader: '{{heading}}',
  body: [
    hero('BuyBack Program', '{{heading}}', ''),
    p('Hi {{first_name}},'),
    p('{{message}}'),
    when('has_button', button('{{button_label}}', '{{button_url}}')),
  ],
};
