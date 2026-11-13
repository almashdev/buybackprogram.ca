import { hero, p, button, notice } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'device_return_started', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller declines the final offer, or a device cannot be bought.', timing: 'At once',
  subject: 'We are sending your {{device_name}} back',
  preheader: 'Free return within {{return_days}} days.',
  body: [
    hero('Return started', 'Your device is coming back to you', 'Sale {{sale_code}}.'),
    notice('info', 'Why', '{{reason}}'),
    p('We ship it back within {{return_days}} days at no cost to you. You get the tracking number by email when it leaves.'),
    button('Open my sale', '@sale'),
  ],
};
