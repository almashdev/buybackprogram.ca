import { hero, when, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'partner_statement_ready', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'An Admin approves a partner\'s monthly statement.', timing: 'At once',
  subject: '{{#if changed}}Your corrected statement for {{month_label}}{{else}}Your partner statement for {{month_label}}{{/if}}{{#if pays}}: {{amount}}{{/if}}',
  preheader: '{{#if pays}}{{amount}} goes out with our next weekly payments.{{else}}Nothing is paid this time. What you earned moves to your next statement.{{/if}}',
  footer: 'You are receiving this because you are a BuyBack Program referral partner.',
  body: [
    hero('Partner program', 'Your {{month_label}} statement', 'For {{partner_name}}.{{#if changed}} This one replaces the statement we sent before.{{/if}}'),
    when('pays', [p('We pay you {{amount}}. It goes out by Interac e-Transfer with our next weekly payments, to the email address this message is sent to.')]),
    when('carries', [p('{{carried}} moves to your next statement. We pay from {{minimum}}, so smaller amounts add up first.')]),
    when('owes', [p('{{carried}} comes off your next statement. A correction was larger than what you earned. Your page shows why.')]),
    when('waits', [p('{{waiting}} is not counted yet, because the sale behind it is not settled. It comes on a later statement once it is.')]),
    button('See my statement', '@partner'),
    small('Your page has every line and a PDF. Does something look wrong? Reply to this email.'),
  ],
};
