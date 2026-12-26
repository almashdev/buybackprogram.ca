import { hero, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'document_to_sign', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff send a document to be signed: each signer gets a private link.', timing: 'At once',
  subject: 'Please sign {{document_number}}: {{document_title}}',
  preheader: 'Read it, fill in your places and sign by {{sign_by}}.',
  footer: 'You are receiving this because BuyBack Program sent you a document to sign.',
  body: [
    hero('To sign', 'A document for you to sign', 'Hi {{first_name}}, please read this document, fill in your places and sign it. It works on a phone or a computer.'),
    facts(['Document', '{{document_title}}'], ['Number', '{{document_number}}'], ['Sign by', '{{sign_by}}']),
    button('Read and sign', '{{sign_url}}'),
    small('This link is private to you. Please do not forward it. Questions? Reply to this email.'),
  ],
};
