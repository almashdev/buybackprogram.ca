import { hero, p, small, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'seller_identity_needed', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller signs and has no approved ID check.', timing: 'At once',
  subject: 'One more step: a photo of your ID',
  preheader: 'Needed before we can pay you.',
  body: [
    hero('ID needed', 'Add a photo of your ID', 'The law on second-hand goods asks us to confirm who we buy from.'),
    p('Take a photo of the front of your driver licence, passport or provincial photo card. The name must match the name you signed with. The photo is deleted 30 days after we review it.'),
    button('Add my ID', '@sale'),
    small('You can ship your device in the meantime. Nothing is paid before this step.'),
  ],
};
