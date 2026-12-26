import { hero, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'document_signed', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Everyone has signed and the signed PDF is ready.', timing: 'At once',
  subject: 'Signed: {{document_number}}, {{document_title}}',
  preheader: 'The signed copy is ready to download.',
  footer: 'You are receiving this because BuyBack Program sent you a document to sign.',
  body: [
    hero('Signed', 'Signed, thank you', 'Hi {{first_name}}, everyone has signed, and the signed copy is ready. Its last page is the certificate: who signed, when and how.'),
    facts(['Document', '{{document_title}}'], ['Number', '{{document_number}}']),
    button('Download the signed PDF', '{{sign_url}}'),
    small('The link works for 60 days. Save the PDF with your papers.'),
  ],
};
