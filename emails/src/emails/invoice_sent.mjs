import { hero, facts, button, small, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'invoice_sent', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Finance or an Admin sends an invoice, its new version, or the same one again.', timing: 'At once',
  subject: '{{#if changed}}Changed: invoice{{else}}Invoice{{/if}} {{invoice_number}} from {{from_name}}, {{owed}}',
  preheader: 'Please pay by {{due_on}}.',
  footer: 'You are receiving this because {{from_name}} sent you an invoice.',
  body: [
    hero('Invoice', '{{#if changed}}Your invoice has changed{{else}}Your invoice is ready{{/if}}', 'Hi {{first_name}}, {{#if changed}}this is version {{version}} of invoice {{invoice_number}}. It takes the place of the one you have.{{else}}here is invoice {{invoice_number}} from {{from_name}}.{{/if}}'),
    facts(['Invoice', '{{invoice_number}}'], ['Total', '{{total}}'], ['To pay', '{{owed}}'], ['Pay by', '{{due_on}}']),
    when('etransfer', [facts(['Interac e-Transfer to', '{{etransfer}}'], ['Write in the message', '{{invoice_number}}'])]),
    button('See the invoice', '@invoice'),
    small('The page has every line, how to pay and a PDF for your records. The link is private to you. Questions? Reply to this email.'),
  ],
};
