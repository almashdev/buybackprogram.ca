import { hero, p, button, notice, small, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'offer_withdrawn', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff cancel a sale before the device arrives.', timing: 'At once',
  subject: 'Your sale {{sale_code}} was cancelled',
  preheader: 'Nothing more is needed from you.',
  body: [
    hero('Sale cancelled', 'We cancelled this sale', 'Sale {{sale_code}} for your {{device_name}}.'),
    notice('info', 'Why', '{{reason}}'),
    p('Nothing more is needed from you. If you already sent the device, reply to this email right away so we can look out for it.'),
    when('dropoff_cancelled', [small('Your drop-off on {{dropoff_time}} is cancelled. The attached file takes it out of your calendar.')]),
    button('Get a new quote', '@estimator'),
  ],
};
