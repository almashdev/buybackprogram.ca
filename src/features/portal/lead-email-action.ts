'use server';
import { sendLeadEmail, type LeadEmailResult } from '@almash/kit/email';
import { investorDeps } from '@/server/investor';
import { ask } from '@/server/staff';

/** Email a lead from the site (kit lead-email): the email is made here, never in the browser. */
export async function emailLead(id: string, v: { subject: string; body: string }): Promise<LeadEmailResult> {
  const me = await ask<{ name: string }>('staff_read', 'whoami');
  return sendLeadEmail({ brand: investorDeps().brand, id, subject: v.subject, body: v.body, from: me.name, send: (p) => ask('staff_do', 'lead_email', p) });
}
