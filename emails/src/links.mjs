// Every link an email may use. Paths only; the site origin is set in one place.
export const SITE = 'https://buybackprogram.ca';
export const PATHS = {
  home: '/',
  terms: '/terms',
  privacy: '/privacy',
  guides: '/guides',
  staff_guide: '/staff/guide',
  estimator: '/#estimator',
  business: '/#business-sales',
  my_request: '/my-request/{{request_token}}',
  staff_leads: '/staff/leads',
  staff_lead: '/staff/leads/{{lead_id}}',
  staff_health: '/admin/health',
  staff_home: '/staff',
  sale: '/sale/{{sale_token}}',
  sale_statement: '/sale/{{sale_token}}/statement',
  sale_review: '/sale/{{sale_token}}/review',
  worth_model: '/worth/{{model_slug}}',
  staff_reviews: '/staff/reviews',
  staff_chat: '/staff/chats/{{chat_id}}',
  account: '/account',
  account_in: '/account/link/{{link_token}}?p=in',
  account_reset: '/account/link/{{link_token}}?p=reset',
  account_set: '/account/link/{{link_token}}?p=set',
  staff_sale: '/staff/sales/{{sale_id}}',
  staff_sales: '/staff/sales',
  staff_payouts: '/staff/payouts',
  staff_approvals: '/staff/payouts?view=approve',
  staff_identity: '/staff/identity',
  staff_intake: '/staff/intake',
  admin_usage: '/admin/usage',
  admin_api: '/admin/api',
  account_sign_in: '/account/sign-in',
  staff_commissions: '/staff/commissions',
  staff_money: '/staff/money?month={{month}}',
  staff_accounting: '/staff/accounting?view=pl',
  account_rewards: '/account/rewards',
};
export function url(name) {
  if (!Object.prototype.hasOwnProperty.call(PATHS, name)) throw new Error('Unknown link: ' + name + '. Add it to src/links.mjs.');
  return SITE + PATHS[name];
}
