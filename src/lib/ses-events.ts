import { sesEvents } from '@almash/kit/email';

export interface SesReport { p_address: string; p_reason: 'bounce' | 'complaint'; p_message_id: string | null; p_source: string | null }
/** The bounces and complaints of one Amazon SES report, with what the database needs to tell our mail from another sender's (app.ses_event). */
export function sesReports(message: string): SesReport[] {
  const events = sesEvents(message);
  if (!events.length) return [];
  const source = (JSON.parse(message) as { mail?: { source?: unknown } }).mail?.source;
  return events.map((e) => ({ p_address: e.email, p_reason: e.kind, p_message_id: e.messageId, p_source: typeof source === 'string' ? source.slice(0, 320) : null }));
}
