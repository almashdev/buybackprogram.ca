import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_document_signed', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'Everyone has signed and the signed PDF is ready: sent to the staff member who made it.', timing: 'At once',
  subject: 'Signed: {{document_number}}, {{document_title}}',
  preheader: 'The signed PDF is on its page.',
  body: [
    hero('Documents to sign', 'A document is signed', 'Hi {{first_name}}, everyone has signed. The PDF and its certificate are on its page.'),
    facts(['Document', '{{document_title}}'], ['Number', '{{document_number}}']),
    button('Open the document', '{{sign_url}}'),
  ],
};
