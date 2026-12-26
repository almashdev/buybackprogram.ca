import 'server-only';
import { pushSender } from '@/integrations/push';
import { phoneAlertsRefused, type FcmDue } from '@almash/kit/push';
import { rpc } from './db';
import { NOT_SET_UP } from '@/lib/job-outcome';

// Phone alerts leave from the minute tick: up to 50 due alerts, each through Firebase, the outcomes recorded (a removed
// app forgets its phone). Without the Firebase key in production the queue waits (docs/handoff/OWNER_STEPS.md).
export async function runPush(): Promise<{ sent: number; idle?: string }> {
  const sender = pushSender();
  if (!sender) return { sent: 0, idle: NOT_SET_UP };
  const due = await rpc<{ rows: Array<FcmDue & { id: number }> }>('push_due', { p: { limit: 50 } });
  const results: Array<Record<string, unknown>> = [];
  for (const d of due.rows) results.push({ id: d.id, ...(await sender.send(d)) });
  if (results.length) await rpc('push_result', { p: { results } });
  // Firebase or Apple refuses our keys: the failed job tells the Admins through self-healing until an alert goes through
  const why = phoneAlertsRefused(); if (why) throw new Error(why);
  return { sent: results.filter((r) => r.outcome === 'sent').length };
}
