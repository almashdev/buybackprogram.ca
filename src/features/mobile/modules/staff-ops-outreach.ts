// Outreach (0178) as app pages: the same reads, words and actions as /staff/outreach on the website.
import { CHECKED, KIND, LIST_HELP, PURPOSE, STEP, VIEWS, batchTitle, blockWords, canChange, canReturn, canStop, messageWord, paceWords, sourceWords, statusTone, statusWord, type Batch, type Company, type Outreach, type Prospect } from '../../outreach/words.ts';
import { stop } from '../../../lib/dates.ts';
import type { Act, Block, Field, Item, Page, Tone } from './staff-ops-model.ts';
import { when } from './staff-ops-shape.ts';

const f = (key: string, label: string, kind: Field['kind'] = 'text', more: Partial<Field> = {}): Field => ({ key, label, kind, ...more });
const TONE: Record<ReturnType<typeof statusTone>, Tone> = { ok: 'ok', warm: 'warn', bad: 'bad', muted: 'quiet' };
const badge = (p: Prospect) => ({ text: statusWord(p), tone: TONE[statusTone(p.status)] });
const ASK: Omit<Act, 'values'> = { name: 'outreach_ask', label: 'Ask an Admin to approve', kind: 'primary', done: 'An Admin has it now.' };
const save = (p?: Prospect): Act => ({ name: 'outreach_save', label: p ? 'Save the change' : 'Add the company', done: p ? 'Saved.' : 'Added.', ...(p ? { values: { id: p.id } } : {}), fields: [
  f('kind', 'Kind', 'pick', { options: [{ value: 'bulk', label: KIND.bulk }, { value: 'partner', label: KIND.partner }], value: p?.kind ?? 'bulk' }), f('company', 'Company', 'text', { required: true, value: p?.company }), f('place', 'City or town', 'text', { required: true, value: p?.place }),
  f('website', 'Their website', 'text', { value: p?.website ?? undefined }), f('email', 'Business email', 'text', { required: true, value: p?.email }), f('found_url', 'The page of their website with this address', 'text', { value: p?.found_url ?? undefined }), f('found_on', 'Day you saw it there', 'date', { value: p?.found_on ?? undefined, hint: '2027-01-31' }),
  f('fits', 'Why our message fits their work', 'text', { required: true, value: p?.fits }), f('no_refusal', CHECKED, 'bool'),
  f('consent_note', 'A free or personal address: how they agreed (optional)', 'text', { value: p?.consent_note ?? undefined }), f('consent_on', 'On which day they agreed', 'date', { value: p?.consent_on ?? undefined, hint: '2027-01-31' })] });
const text = (subject: string, body: string) => `${subject}\n\nHello,\n\n${body}`;

function waiting(b: Batch, admin: boolean): Block[] {
  const people: Item[] = (b.people ?? []).map((p) => ({ key: p.id, title: `${p.company}, ${p.place}`, to: `/staff/outreach/${p.id}`, lines: [`To: ${p.email}`, sourceWords(p), p.fits, ...p.messages.map((m) => `${STEP[m.step]}. ${text(m.subject, m.body)}`)],
    acts: admin ? [{ name: 'outreach_leave_out', label: 'Leave out', kind: 'quiet', admin: true, done: 'Left out.', values: { id: p.id } }] : undefined }));
  return [{ t: 'list', title: batchTitle(b), empty: '', warn: true, items: people },
    { t: 'text', text: `Asked by ${b.asked_by ?? 'a person who left'}, ${stop(when(b.asked_at))} Each email also carries our mailing address and an unsubscribe link.${admin ? '' : ' An Admin decides.'}` },
    ...(admin ? [{ t: 'form', title: 'Approve the batch', act: { name: 'outreach_decide', label: 'Approve these messages', kind: 'primary', admin: true, confirm: 'Approve? The first message goes out on the next weekday hours, and two follow-ups at most.', done: 'Approved.', values: { id: b.id, approve: true } } } as Block,
      { t: 'form', title: 'Or send it back', act: { name: 'outreach_decide', label: 'Send the batch back', kind: 'quiet', admin: true, done: 'Sent back.', values: { id: b.id, approve: false }, fields: [f('why', 'What to change', 'text', { required: true })] } } as Block] : [])];
}
export function outreachPage(d: Outreach, view: string, admin: boolean): Page {
  const c = d.counts, block = blockWords(d.state), blocks: Block[] = block ? [{ t: 'note', kind: 'warn', text: block }] : [];
  if (view === 'list') {
    blocks.push({ t: 'tiles', items: [{ k: 'Ready', v: String(c.ready) }, { k: 'Wait for an Admin', v: String(c.asked), warn: c.asked > 0 }, { k: 'Being written to', v: String(c.writing) }, { k: 'Answers and leads', v: String(c.answers) }] }, { t: 'text', text: paceWords(d.state) });
    for (const k of ['partner', 'bulk'] as const) { const n = (d.rows ?? []).filter((r) => r.kind === k && r.status === 'ready').length; if (n > 1) blocks.push({ t: 'form', title: k === 'partner' ? 'Every shop that is ready' : 'Every company that is ready', intro: `${Math.min(n, d.state.batch_max)} in one batch, the newest first.`, act: { ...ASK, values: { kind: k } } }); }
    blocks.push({ t: 'list', title: 'Every company', empty: 'Nobody is on the list yet. Add a shop or a company first.', items: (d.rows ?? []).map((r) => ({ key: r.id, title: r.company, to: `/staff/outreach/${r.id}`, badges: [badge(r)], lines: [`${KIND[r.kind]}, ${r.place}`, r.email, sourceWords(r)], ...(r.status === 'ready' ? { acts: [{ ...ASK, values: { id: r.id } }] } : {}) })) });
  } else if (view === 'add') {
    blocks.push({ t: 'form', title: 'Add a company', intro: 'The law lets us write only to an address that the company itself published, about its own work. Keep the page and the day.', act: save() },
      { t: 'form', title: 'Add a list', intro: LIST_HELP, act: { name: 'outreach_import_look', label: 'Check the list', kind: 'quiet', done: 'Checked. Read the lines below, then add them.', fields: [f('csv', 'Paste the list (CSV)', 'long', { required: true }), f('checked', 'I read each page: none asks for no sales email', 'bool')] } });
    if (d.import) {
      const good = d.import.filter((x) => x.ok).length;
      blocks.push({ t: 'list', title: `Your list: ${good} of ${d.import.length} can be added`, empty: '', items: d.import.map((x) => ({ key: String(x.line), title: x.company || `Line ${x.line + 1}`, badges: [x.ok ? { text: 'Can be added', tone: 'ok' as Tone } : { text: 'Left out', tone: 'bad' as Tone }], lines: [x.email, ...(x.why ? [x.why] : [])].filter(Boolean) })) });
      if (good) blocks.push({ t: 'form', title: 'Add them', act: { name: 'outreach_import_add', label: good === 1 ? 'Add the company' : `Add the ${good} companies`, kind: 'primary', done: 'Added.' } });
      blocks.push({ t: 'form', title: 'Or start again', act: { name: 'outreach_import_add', label: 'Throw this list away', kind: 'quiet', done: 'Gone.', values: { drop: true } } });
    }
  } else if (view === 'approve') {
    const all = d.batches ?? [];
    blocks.push(...all.filter((b) => b.status === 'waiting').flatMap((b) => waiting(b, admin)));
    if (!c.asked) blocks.push({ t: 'text', title: 'Nothing waits', text: 'Ask for approval in the Companies tab.' });
    blocks.push({ t: 'list', title: 'Decided', empty: 'Nothing is decided yet.', items: all.filter((b) => b.status !== 'waiting').map((b) => ({ key: b.id, title: batchTitle(b), badges: [b.status === 'approved' ? { text: 'Approved', tone: 'ok' as Tone } : { text: 'Sent back', tone: 'quiet' as Tone }], lines: [`Asked by ${b.asked_by ?? 'a person who left'}, ${when(b.asked_at)}`, ...(b.decided_by ? [`Decided by ${b.decided_by}, ${when(b.decided_at)}`] : []), ...(b.why ? [b.why] : [])] })) });
  } else blocks.push({ t: 'text', text: `{company}, {place} and {sender} are filled in for each email. A change counts from the next batch.${admin ? '' : ' An Admin changes the words.'}` },
    { t: 'list', title: 'Wording', empty: '', items: (d.words ?? []).map((w) => ({ key: `${w.kind}${w.step}`, title: `${KIND[w.kind]}: ${STEP[w.step]!.toLowerCase()}`, lines: [text(w.subject, w.body)],
      acts: admin ? [{ name: 'outreach_words_save', label: 'Change the words', kind: 'quiet', admin: true, done: 'Saved.', values: { kind: w.kind, step: String(w.step) }, fields: [f('subject', 'Subject', 'text', { required: true, value: w.subject }), f('body', 'Message, after "Hello,"', 'long', { required: true, value: w.body })] }] : undefined })) });
  return { title: 'Outreach', purpose: PURPOSE, tabs: { param: 'view', current: view, items: VIEWS.map(([value, label]) => ({ value, label: value === 'approve' && c.asked ? `${label} (${c.asked})` : label })) }, ...(view === 'add' ? { primary: 'Add a company' } : {}), blocks };
}
export function outreachCompanyPage(p: Company): Page {
  const block = p.status === 'writing' ? blockWords(p.state) : null;
  const acts: Act[] = [...(p.status === 'ready' ? [{ ...ASK, values: { id: p.id } }] : []), ...(canChange(p) ? [{ ...save(p), label: 'Change the details', kind: 'quiet' as const }] : []), ...(canReturn(p) ? [{ name: 'outreach_again', label: 'Put it back on the list', done: 'It is ready again.', values: { id: p.id } }] : []),
    ...(canStop(p) ? [{ name: 'outreach_stop', label: 'Do not write to them', kind: 'danger' as const, done: 'Stopped.', values: { id: p.id }, fields: [f('why', 'Why (optional)')] }] : [])];
  return { title: p.company, purpose: `${KIND[p.kind]}, ${p.place}`, blocks: [...(block ? [{ t: 'note', kind: 'warn', text: block } as Block] : []),
    { t: 'list', title: 'Details', empty: '', items: [{ key: p.id, title: p.email, badges: [badge(p)], lines: [sourceWords(p), ...(p.found_url ? [p.found_url] : []), p.fits, `Emails sent: ${p.sent} of 3`, ...(p.next_at ? [`Next email: from ${when(p.next_at)}`] : []), `Added: ${when(p.created_at)}${p.added_by ? `, ${p.added_by}` : ''}`], ...(p.lead_id ? { to: `/staff/leads/${p.lead_id}` } : {}), acts }] },
    ...(p.messages.length ? [{ t: 'list', title: 'Messages', empty: '', items: p.messages.map((m) => ({ key: String(m.step), title: STEP[m.step]!, lines: [messageWord(m), text(m.subject, m.body)] })) } as Block] : []),
    { t: 'list', title: 'History', empty: 'Nothing yet.', items: p.history.map((h, i) => ({ key: String(i), title: h.what, lines: [`${when(h.at)}${h.by ? `, ${h.by}` : ''}`] })) }] };
}
