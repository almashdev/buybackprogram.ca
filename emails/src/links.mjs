// Every link an email may use. Paths only; the site origin is set in one place.
export const SITE = 'https://buybackprogram.ca';
export const PATHS = {
  home: '/',
  terms: '/terms',
  privacy: '/privacy',
  estimator: '/#estimator',
  business: '/#business-sales',
  my_request: '/my-request/{{request_token}}',
  staff_leads: '/staff/leads',
  staff_lead: '/staff/leads/{{lead_id}}',
  staff_health: '/admin/health',
};
export function url(name) {
  if (!Object.prototype.hasOwnProperty.call(PATHS, name)) throw new Error('Unknown link: ' + name + '. Add it to src/links.mjs.');
  return SITE + PATHS[name];
}
