import 'server-only';
import { CUSTOMER_TOPICS, topicLabel } from '@/features/push/topics';
import { rpc } from '@/server/db';
import { MobileError, type Handler } from '../registry';
import { readPush } from '../contract';

// Phone alerts for a signed-in seller: the same database functions and topics as the site's alerts card
// (push_register, push_set_topics ...). Notices reach the phone through the seller_notice trigger and the minute sender.
const who = (id: string) => ({ seller_id: id });

export const sellerPushHandlers: Handler[] = [
  { method: 'POST', pattern: '/seller/push', auth: 'seller', perMinute: 20, write: true, run: async (c) => {
    const r = readPush(c.body);
    if (!r.ok) throw new MobileError(r.message, 'bad_request', 400);
    return rpc('push_register', { p: { ...who(c.seller!.id), token: r.v.token, platform: r.v.platform, device: r.v.device } });
  } },
  { method: 'POST', pattern: '/seller/push/remove', auth: 'seller', perMinute: 20, write: true, run: async (c) => {
    const t = (c.body as { token?: unknown } | null)?.token;
    return rpc('push_unregister', { p: { ...who(c.seller!.id), token: typeof t === 'string' ? t.slice(0, 4096) : null, id: null } });
  } },
  { method: 'GET', pattern: '/seller/push/topics', auth: 'seller', perMinute: 60, run: async (c) => {
    const token = c.query.get('token');
    const state = await rpc<{ role: 'customer'; all: string[]; topics: string[]; chosen: boolean; this_device: boolean; devices: Array<{ id: string; device: string; platform: string; this: boolean }> }>('push_state', { p: { ...who(c.seller!.id), token: token ? token.slice(0, 4096) : null } });
    return { ...state, labels: Object.fromEntries(CUSTOMER_TOPICS.map((t) => [t, topicLabel('customer', t)])) };
  } },
  { method: 'POST', pattern: '/seller/push/topics', auth: 'seller', perMinute: 30, write: true, run: async (c) => {
    const t = (c.body as { topics?: unknown } | null)?.topics;
    const topics = Array.isArray(t) ? t.filter((x): x is string => typeof x === 'string' && (CUSTOMER_TOPICS as readonly string[]).includes(x)).slice(0, 12) : null;
    if (!topics) throw new MobileError('Choose the alerts you want.', 'bad_request', 400);
    return rpc('push_set_topics', { p: { ...who(c.seller!.id), topics } });
  } },
  { method: 'POST', pattern: '/seller/push/test', auth: 'seller', perMinute: 5, write: true, run: async (c) => rpc('push_test', { p: who(c.seller!.id) }) }
];
