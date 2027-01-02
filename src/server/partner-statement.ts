import 'server-only';
import { cadExact } from '@/lib/cad';
import { longDate, shortDay } from '@/lib/dates';
import { brandedPdf } from '@/lib/pdf';
import { KINDS, fileName, monthLabel, outcome, sums, type Statement } from '@/features/partner-statements/doc';

/** The PDF copy of a statement: the partner's page, the staff page and the phone app give the same file. */
export function partnerStatementPdf(s: Statement & { status?: string }, name: string): Response {
  const draft = s.status === 'draft' || s.status === 'checked';
  const pdf = brandedPdf({
    title: `Partner statement, ${monthLabel(s.month)}`,
    intro: s.status === 'void' ? 'VOID. Another statement takes its place.' : `${draft ? 'This is a draft. It is not approved yet. ' : ''}${outcome(s)}`,
    facts: [['Partner', name], ['Month', monthLabel(s.month)], ...(s.approved_at ? [['Approved', longDate(s.approved_at)] as [string, string]] : [])],
    head: ['For', 'What', 'Date', 'Amount'], widths: [240, 108, 84, 84],
    rows: [...s.lines.map((l) => [l.why ? `${l.label} (${l.why})` : l.label, KINDS[l.kind], shortDay(l.on), cadExact(l.cents)]), ...sums(s).map(([k, v]) => [k, '', '', v])],
    notes: [`Each sale counts once, after the seller is paid.${s.min_cents ? ` We pay from ${cadExact(s.min_cents)}; a smaller amount moves to the next statement.` : ''} A question about a line? Reply to the email of this statement.`]
  });
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${fileName(s.month)}"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' } });
}
