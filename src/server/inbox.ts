import 'server-only';
import { inboxAction } from '@almash/kit/inbox';
import { investorDeps } from './investor';

// The staff inbox (0174; kit inbox), one way in for the site's page and the phone app. `door` is the staff door as the person who asks: the
// database decides what they see and may do.
type Door = <T>(call: 'staff_read' | 'staff_do', name: string, p?: Record<string, unknown>) => Promise<T>;
export async function staffInbox(by: string, door: Door, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const from = body.action === 'email' ? (await door<{ name: string }>('staff_read', 'whoami')).name : '';
  return inboxAction({
    by, read: (p) => door('staff_read', 'inbox', p), act: (p) => door('staff_do', 'inbox', p),
    email: { brand: investorDeps().brand, from, send: (p) => door('staff_do', 'inbox_email', p) }
  }, body);
}
