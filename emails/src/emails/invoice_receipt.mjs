import { hero, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'invoice_receipt', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Finance or an Admin records a payment on an invoice.', timing: 'At once',
  subject: '{{#if is_paid}}Paid: invoice {{invoice_number}}{{else}}We received {{amount}} for invoice {{invoice_number}}{{/if}}',
  preheader: '{{#if is_paid}}Nothing is left to pay. Thank you.{{else}}{{owed}} is left to pay.{{/if}}',
  footer: 'You are receiving this because {{from_name}} sent you an invoice.',
  body: [
    hero('Receipt', '{{#if is_paid}}Your invoice is paid{{else}}We have your payment{{/if}}', 'Hi {{first_name}}, we received {{amount}} for invoice {{invoice_number}}. Thank you.'),
    facts(['Received', '{{amount}}'], ['On', '{{paid_on}}'], ['Invoice', '{{invoice_number}}'], ['Invoice total', '{{total}}'], ['Left to pay', '{{owed}}']),
    button('See the invoice', '@invoice'),
    small('The page has a PDF that shows this payment. Questions? Reply to this email.'),
  ],
};
