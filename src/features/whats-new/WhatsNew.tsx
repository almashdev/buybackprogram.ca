import { pickRelease } from '@almash/kit/whatsnew';
import { WhatsNew as Popup } from '@almash/kit/whatsnew/widget';
import '@almash/kit/whatsnew/whatsnew.css';
import { ask } from '@/server/staff';
import { markReleaseSeen } from '@/server/actions/whats-new';
import { STAFF_NOTES } from './notes';

// The "What's new" link in the portal menu; the pop-up opens by itself once after a release this person has not seen.
export async function WhatsNew() {
  const r = await ask<{ seen: string[] }>('staff_read', 'release_seen').catch(() => null);
  const pick = r ? pickRelease(STAFF_NOTES, r.seen) : null;
  if (!pick) return null;
  return <Popup {...pick.latest} autoOpen={pick.autoOpen} onSeen={markReleaseSeen} className="pb" />;
}
