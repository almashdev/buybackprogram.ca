import 'server-only';
import type { CheckReply } from '@almash/kit/sso';
import { stepUpOf, type StepUp } from '@/features/account/step-up';
import { SLUG } from '@/lib/env';
import { hubPost } from './hub';
import type { Staff } from './staff';

/** Whether this person passed the second step in the last 15 minutes (the money rule of the kit). */
export const stepUp = (me: Staff): Promise<StepUp> => stepUpOf(me.session, (s) => hubPost<CheckReply>('/internal/v1/sso/check', { sid: s.sid, staff_id: s.staff_id, biz: SLUG }));
