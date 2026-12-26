import 'server-only';
import { createLeadsRoute, leadOp, type LeadsDeps } from '@almash/kit/leads/server';
import { env } from '@/lib/env';
import { rpc } from './db';
import { allowed, clientKey } from './forms';
import { getStaff } from './staff';

// A form left unfinished (REQ-112): the contact typed into it, kept by the site's /api/lead/typed and the app. The database (lead_typed) makes a
// lead of it when the person does not send the form. Nothing is ever written to them by the site.
const deps: LeadsDeps = {
  rpc: async <T,>(name: Parameters<LeadsDeps['rpc']>[0], p: Record<string, unknown>) =>
    (name === 'lead_typed' || name === 'lead_form_done' || name === 'lead_forget' ? rpc<T>(name, { p }) : (null as T)),   // the phone box is the site's own (/api/phone-box)
  forms: { sell: { finish: false }, bulk: { finish: false }, contact: { finish: false }, ask_us: { finish: false }, buy: { finish: false } },
  visitor: async () => (await clientKey()).key ?? 'unknown', limit: async (action, max, window) => allowed(action, (await clientKey()).key, max, window),
  account: async () => null, staff: async () => !!(await getStaff()), allowHeadless: env.appEnv !== 'production'
};
export const unsentRoute = createLeadsRoute(deps);
export const unsentFromApp = (b: unknown) => leadOp({ ...deps, staff: undefined }, b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
