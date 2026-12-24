import { hero, p, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'data_wipe_certificate', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'The sale is paid and every device we bought is recorded as erased.', timing: 'At once, right after the payout email or when Intake record the erasure later',
  subject: 'Your data-wipe certificate for sale {{sale_code}}',
  preheader: 'It says how and when your {{device_name}} was erased.',
  body: [
    hero('Data erased', 'Your data-wipe certificate is ready', '{{first_name}}, your {{device_name}} was erased and the certificate says how and when.'),
    facts(['Sale', '{{sale_code}}'], ['Verification code', '{{certificate_code}}']),
    button('Download the certificate (PDF)', '@sale_certificate'),
    p('Anyone you show it to can check the code on [our certificate page](@certificate). That page shows no name, sale number or device number.'),
    small('Keep it with your records. You can download it again from your sale page.'),
  ],
};
