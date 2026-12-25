import 'server-only';
import { rpc } from '@/server/db';
import { openGlance } from '@/server/glance';
import { readGlanceCard, readGlancePhone } from '../glance-view';
import { MobileError, type Ctx, type Handler } from '../registry';
import { full } from './seller-auth';

// The widget and the Lock Screen and Dynamic Island card (REQ-120). The app posts the phone it runs on and gets the person's view
// back; it tells when a card runs, was swiped away or is over; a phone nobody is signed in on is forgotten. Whose phone it is comes
// from the sign-in of the request, never from the body.
const open = async (kind: 'seller' | 'staff', session: string, c: Ctx) => {
  const a = await openGlance(kind, session, c.body);
  // a suspended person: "sign in again" empties the widget, a refusal would leave the old one there
  if (!a) throw new MobileError('Sign in to see this.', 'auth', 401);
  return a;
};
export const glanceHandlers: Handler[] = [
  { method: 'POST', pattern: '/seller/glance', auth: 'seller', perMinute: 30, run: (c) => open('seller', full(c).session, c) },
  { method: 'POST', pattern: '/staff/glance', auth: 'staff', perMinute: 30, run: (c) => open('staff', c.staff!.key_id, c) },
  { method: 'POST', pattern: '/seller/glance/card', auth: 'seller', perMinute: 30, run: (c) => {
    const card = readGlanceCard(c.body);
    if (!card) throw new MobileError('That is not a card.', 'bad_request', 400);
    return rpc('glance_card_of', { p: { ...card, kind: 'seller', session: full(c).session } });
  } },
  // Only the phone itself knows its alert address, and all this does is forget it.
  { method: 'POST', pattern: '/glance/forget', auth: 'public', perMinute: 20, run: (c) => rpc('glance_forget', { p_token: readGlancePhone(c.body).token }) }
];
