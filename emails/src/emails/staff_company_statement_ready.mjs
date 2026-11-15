import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_company_statement_ready', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'The monthly job drafts last month\'s company statement.', timing: 'Monthly job',
  subject: 'The {{month_label}} statement draft is ready',
  preheader: 'Check it and finalise it when the expenses are in.',
  body: [
    hero('Money', 'The {{month_label}} statement is drafted', 'Money in and out by ledger account, with every expense recorded so far.'),
    p('Add any expense still missing, then press Finalise. A final month takes no more changes; the CSV and PDF are ready for the bookkeeper.'),
    button('Open the statement', '@staff_money'),
  ],
};
