import 'server-only';
import { createLearn, type LearnRpc } from '@almash/kit/learn';
import { rpc } from '@/server/db';

// Guides, academy and investor deck (kit learn, docs/kit/guides-academy-deck.md in the platform repo). Every call is a
// function of schema app from the learn migration; the staff id always comes from the signed-in session.
const learnRpc: LearnRpc = rpc as unknown as LearnRpc;
export const learn = createLearn(learnRpc);
export const LEARN = { guide: '/staff/guide', academy: '/staff/academy', setup: '/admin/academy', deck: '/admin/deck' } as const;
