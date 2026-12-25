import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { addPushToStartTokenListener } from 'expo-widgets';
import { report } from '@almash/kit/native-app/problem';
import { createGlance, type GlanceAnswer, type HomeWidget, type LiveFactory } from '@almash/kit/native-app/glance';
import { widgetPictures } from '@almash/kit/native-app/glance-pictures';
import { api, hasKey, hasSeller, onChange, platform, SITE } from './session';
import { fcmToken } from './push';
import { glanceAfter } from './quick';
import { getInvestorToken } from './screens/admin/investorSession';
import home from './widgets/glance';
import live from './widgets/live';
import { look } from './widgets/look';

// The Home Screen and Lock Screen widget, and the card on the Lock Screen and in the Dynamic Island (REQ-120). The words come from the
// site (src/features/mobile/glance-view.ts). A person who is staff and a seller sees their work. A keychain that is still locked
// throws, which leaves everything as it is.
type Read = Exclude<GlanceAnswer, 'out' | null>;
export const glance = createGlance({
  platform, app: Constants.expoConfig?.version ?? '0.0.0', look, home: home as HomeWidget | null, live: live as LiveFactory | null,
  onStartToken: addPushToStartTokenListener, pictures: widgetPictures(SITE),
  phone: async () => (Device.isDevice ? fcmToken() : null),
  async read(p): Promise<GlanceAnswer> {
    for (const [who, held] of [['staff', hasKey], ['seller', hasSeller]] as const) {
      if (!(await held())) continue;
      const r = await api.post<Read>(who, `/${who}/glance`, p);
      if (r.ok) return r.data;
      if (r.code !== 'auth') return null;
    }
    // an investor has no day to show, and is signed in
    const investor = (await getInvestorToken()) !== null;
    // nobody is signed in, or the sign-in has ended: the server forgets the phone, the widget empties
    if (p.token) await api.post('public', '/glance/forget', { token: p.token });
    return investor ? { view: { at: '', board: null, live: [] }, showing: null, seen: [] } : 'out';
  },
  // only a seller's phone has a card
  async card(c) {
    if ((await hasKey()) || !(await hasSeller())) return;
    const r = await api.post('seller', '/seller/glance/card', c);
    if (!r.ok) throw new Error(`glance card: ${r.code}`);
  },
  report: (e, part) => report(e, `glance ${part}`)
});
onChange((who, path) => { const when = glanceAfter(who, path); if (when) void glance.run(when === 'now'); });
