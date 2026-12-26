import 'server-only';
import { runLive, type LivePhone } from '@almash/kit/glance';
import { jsonb } from '@almash/kit/db';
import { pushSender } from '@/integrations/push';
import { GLANCE_MIN_APP, glanceView, LOOK, readGlancePhone, type GlanceFacts } from '@/features/mobile/glance-view';
import { publicRead, rpc } from './db';
import { NOT_SET_UP } from '@/lib/job-outcome';

// The widget and the Lock Screen and Dynamic Island card (REQ-120, 0112). The words are made here from the facts of the database.
const models = () => publicRead('glance_items', () => rpc<string[]>('glance_items'));
async function viewOf(facts: GlanceFacts) {
  const { view, refused } = glanceView(facts, await models());
  // what was refused and why, never the words themselves
  if (refused.length) console.warn(`glance ${facts.kind}: ${refused.join('; ')}`);
  return view;
}

/** The app opened: the phone is kept as this person's and gets their view. Null: the sign-in no longer counts, and the phone is forgotten. */
export async function openGlance(kind: 'seller' | 'staff', session: string, body: unknown) {
  const a = await rpc<{ ok: false } | { ok: true; showing: string | null; seen: string[]; facts: GlanceFacts }>('glance_open', { p: { ...readGlancePhone(body), kind, session } });
  return a.ok ? { view: await viewOf(a.facts), showing: a.showing, seen: a.seen } : null;
}

/** The card while the app is closed: each minute the phones that are due, or that a change to a sale just touched, are looked at, and a card is started, changed or ended through Firebase. */
export async function runGlance() {
  const sender = pushSender();
  if (!sender) return { idle: NOT_SET_UP };
  return runLive({
    due: (limit) => rpc<LivePhone[]>('glance_look', { p_limit: limit }),
    view: async (who) => viewOf(await rpc<GlanceFacts>('glance_facts', { p_who: who })),
    send: (d) => sender.sendLive(d),
    done: (results) => rpc('glance_result', { p: jsonb(results) })
  }, { look: LOOK, minApp: GLANCE_MIN_APP });
}
