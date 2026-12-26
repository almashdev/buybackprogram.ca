import { hero, facts, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'document_withdrawn', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff withdraw a document that somebody had signed: sent to the people who signed.', timing: 'At once',
  subject: 'Withdrawn: {{document_number}}, {{document_title}}',
  preheader: 'You signed it, but it does not go ahead.',
  footer: 'You are receiving this because BuyBack Program sent you a document to sign.',
  body: [
    hero('Withdrawn', 'This document does not go ahead', 'Hi {{first_name}}, you signed this document, and we have withdrawn it before everyone signed. It does not bind you or us.'),
    facts(['Document', '{{document_title}}'], ['Number', '{{document_number}}'], ['Why', '{{withdrawn_why}}']),
    small('You do not have to do anything. Questions? Reply to this email.'),
  ],
};
