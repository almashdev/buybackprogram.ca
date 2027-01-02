import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, MONEY_ACTIONS, shapeAction } from './staff-ops-shape.ts';
import { ADMIN_ACTIONS } from './staff-ops-admin.ts';
import { accountPage, alertsPage, commissionsPage, connectPage, disputesPage, documentPage, documentsPage, identityPage, invoicePage, invoicesPage, moneyPage, PAYOUT_VIEWS, payoutActs, payoutState, payoutsPage, riskPage, shopPage, type MoneyData, type Payout } from './staff-ops-pages.ts';
import type { Form as InvoiceForm, Invoice } from '../../invoices/doc.ts';
import { outreachCompanyPage, outreachPage } from './staff-ops-outreach.ts';
import type { Expense } from '../../expenses/words.ts';
import type { Company, Outreach, Prospect } from '../../outreach/words.ts';
import type { Act, Block, Page } from './staff-ops-model.ts';

const acts = (p: Page): Act[] => p.blocks.flatMap((b: Block) => (b.t === 'form' ? [b.act] : b.t === 'list' ? b.items.flatMap((i) => i.acts ?? []) : []));
const allowed = (p: Page) => { for (const a of acts(p)) { const t = a.money ? MONEY_ACTIONS : a.admin ? ADMIN_ACTIONS : ACTIONS; assert.ok(a.name in t, a.name); assert.ok(!a.money || !(a.name in ACTIONS), a.name); for (const k of [...Object.keys(a.values ?? {}), ...(a.fields ?? []).map((f) => f.key)]) assert.ok(k in t[a.name]!, `${a.name}.${k}`); } };
const pay = (o: Partial<Payout>): Payout => ({ id: 'p1', sale_id: 's1', sale_code: 'BB-TEST01', title: 't', kind: 'payout', amount_cents: 20000, method: 'etransfer', status: 'due', needs_approval: false, due_at: '', prepared_by: null, prepared_name: null, approved_name: null,
  sent_at: null, reference: null, fail_reason: null, note: null, seller_name: 'Test Seller', detail: null, blockers: [], late: false, bank_ready: false, awx: null, ...o });

const expense: Expense = { id: 'e1', spent_on: '2026-12-01', category: 'rent', gl: '5100', amount_cents: 100, vendor: 'V', note: null, tax_cents: 0, receipt: null, no_receipt_why: null, paid_by: null, mine: false, paid_back_on: null, paid_back_by: null };
const none: Pick<MoneyData, 'waiting' | 'repeats' | 'people'> = { waiting: { drafts: [], missing: [] }, repeats: [], people: [] };

test('money actions come back behind Face ID and the code, as on the website', () => {
  const names = (y: Payout, awx = false) => payoutActs(y, awx).map((a) => `${a.name}${a.money ? '*' : ''}`);
  assert.deepEqual(names(pay({})), ['payout_prepare']);
  assert.deepEqual(names(pay({ status: 'ready' })), ['payout_send*']);
  assert.deepEqual(names(pay({ status: 'ready', bank_ready: true }), true), ['payout_awx_queue*', 'payout_send*']);
  assert.deepEqual(names(pay({ status: 'ready', bank_ready: true }), false), ['payout_send*']);
  assert.deepEqual(names(pay({ status: 'ready', needs_approval: true }), true), []);
  assert.deepEqual(names(pay({ status: 'ready', awx: { queued: true, status: null, transfer_id: null, request_id: 'r', error: null, claimed: false } }), true), []);
  assert.deepEqual(names(pay({ status: 'sent' })), ['payout_fail*']);
  assert.deepEqual(names(pay({ blockers: ['ID not approved'] })), []);
  assert.deepEqual(payoutActs(pay({ status: 'ready' }), false)[0]!.fields!.map((f) => f.key), ['reference']);
  assert.equal(payoutActs(pay({}), false)[0]!.money, undefined);
  assert.match(payoutState(pay({ status: 'ready', needs_approval: true, prepared_name: 'Pat' })), /waiting for an Admin/);
});
test('every action a page offers is on the server list with only its own fields', () => {
  const p = pay({ status: 'ready', bank_ready: true });
  const totals = { due_cents: 0, due_count: 0, to_approve: 0, sent_today_cents: 0, sent_30d_cents: 0 };
  allowed(payoutsPage({ limit_cents: 100000, me: 'm', awx_on: true, rows: [p, pay({ id: 'p2', status: 'sent' })], totals, days: [] }, 'open', null, null));
  allowed(payoutsPage({ limit_cents: 100000, me: 'm', awx_on: true, rows: [], totals, days: [{ day: '2026-12-01', ledger_cents: 1, count: 1, bank_cents: null, matched: null, note: null }] }, 'days', null, null));
  allowed(moneyPage({ month: '2026-12-01', status: 'live', statement: { lines: [], in_cents: 0, out_cents: 0 }, finalised_at: null, expenses: [expense, { ...expense, id: 'e2', paid_by: 'Pat Example' }, { ...expense, id: 'e3', paid_by: 'Pat Example', paid_back_on: '2026-12-05' }], people: [{ id: 'u1', name: 'Pat Example' }], repeats: [{ id: 'r1', vendor: 'V', category: 'rent', amount_cents: 100, next_on: '2027-01-01', paid_by: null }],
    waiting: { drafts: [{ id: 'd1', due_on: '2026-12-01', vendor: 'V', category: 'rent', amount_cents: 100, tax_cents: 0, paid_by: null }], missing: [{ id: 'e1', spent_on: '2026-12-01', vendor: 'V', category: 'rent', amount_cents: 100 }] }, categories: [{ slug: 'rent', label: 'Rent' }], months: [] }, { people: [], rows: [] }, '2026-12-01'));
  allowed(disputesPage([]));
  allowed(shopPage({ items: [{ id: 'i1', number: 'S1001', title: 'Phone', storage: null, condition: 'good', condition_label: 'Good', colour: null, description: null, price_cents: 10000, status: 'draft', from_sale: false, updated_at: '2026-12-01', photos: [] }], ready: [{ id: 'd1', model_name: 'M', storage: null, condition: 'good', sale_code: 'BB-TEST01' }], conditions: [{ id: 'good', label: 'Good' }], photos_max: 6 }));
  allowed(identityPage([{ id: 'c1', created_at: '2026-12-01', status: 'pending', reason: null, reviewed_at: null, seller_name: null, signer_name: 'Test Person', address: {}, sale_id: 's1', sale_code: 'BB-TEST01', docs: ['d1'] }]));
  allowed(alertsPage({ unread: 1, rows: [] }));
  allowed(connectPage({ rows: [{ id: 'k1', label: 'Key', tail: 'abcd', scope: 'read', who: 'x', mine: true, client: 'Assistant', created_at: '', expires_at: null, last_used_at: null, calls: 0, revoked_at: null }], enabled: true }, 'https://example.test/api/mcp'));
});
test('a final month takes no new expense, and the statement can be shared', () => {
  const d = { month: '2026-11-01', status: 'final' as const, statement: { lines: [{ gl: '4000', label: 'Sales', side: 'in' as const, cents: 5000, count: 2 }], in_cents: 5000, out_cents: 0 }, finalised_at: null, ...none, expenses: [{ ...expense, no_receipt_why: 'Bank fee' }], categories: [], months: [{ month: '2026-11-01', status: 'final' }] };
  const p = moneyPage(d, { people: [], rows: [] }, '2026-11-01');
  assert.equal(acts(p).length, 0);
  assert.match(p.share![0]!.text, /4000,Sales,2,50.00,/);
  assert.equal(p.tabs!.current, '2026-11-01');
});
test('commissions: a sales person sees their own month, an admin sees the table', () => {
  const d = { month: '2026-12-01', locked: false, rows: [{ staff_id: 'a', name: 'Pat', devices: 3, per_device: 500, cents: 1500, taken_back: 0 }], tiers: [{ min_devices: 1, per_device_cents: 500 }], lines: [] };
  assert.equal(commissionsPage(d, '2026-12-01', { id: 'a', role: 'sales' }).blocks[0]!.t, 'kv');
  assert.equal(commissionsPage(d, '2026-12-01', { id: 'b', role: 'sales' }).blocks[0]!.t, 'text');
  assert.equal(commissionsPage(d, '2026-12-01', { id: 'b', role: 'admin' }).blocks[0]!.t, 'table');
});
test('risk and alerts keep the website words and links', () => {
  assert.equal(riskPage({ rows: [], flagged: 0, waiting: 0 }).title, 'Risk');
  const a = alertsPage({ unread: 0, rows: [{ id: '1', tier: 'urgent', title: 'Lead', url: '/staff/leads/1', created_at: '2026-12-01T12:00:00Z', read_at: null }] });
  const list = a.blocks.find((b) => b.t === 'list');
  assert.ok(list && list.t === 'list' && list.items[0]!.to === '/staff/leads/1');
});

test('Money and Accounting offer their PDFs, and Shop devices take photos', () => {
  const money = moneyPage({ month: '2026-10-01', status: 'draft', statement: { lines: [], in_cents: 0, out_cents: 0 }, finalised_at: null, ...none, expenses: [], categories: [], months: [] } as never, { people: [], rows: [] }, '2026-10-01', new Date('2026-12-05T12:00:00Z'), { id: 'a', role: 'admin' });
  assert.deepEqual(money.pdfs, [{ label: 'Statement PDF', title: 'Statement 2026-10', what: { kind: 'statement', month: '2026-10-01' } }]);
  assert.ok(acts(money).some((a) => a.name === 'statement_finalise' && a.admin)); allowed(money);
  const staffMoney = moneyPage({ month: '2026-10-01', status: 'draft', statement: { lines: [], in_cents: 0, out_cents: 0 }, finalised_at: null, ...none, expenses: [], categories: [], months: [] } as never, { people: [], rows: [] }, '2026-10-01', new Date('2026-12-05T12:00:00Z'), { id: 'f', role: 'finance' });
  assert.ok(!acts(staffMoney).some((a) => a.admin));
  const shop = shopPage({ items: [{ id: 'i1', number: 'S0001', title: 'Phone', storage: null, condition: 'good', condition_label: 'Good', colour: null, description: null, price_cents: 5000, status: 'draft', from_sale: false, updated_at: '2026-12-01T00:00:00Z', photos: [{ id: 'p1' }] },
    { id: 'i2', number: 'S0002', title: 'Sold phone', storage: null, condition: 'good', condition_label: 'Good', colour: null, description: null, price_cents: 5000, status: 'sold', from_sale: false, updated_at: '2026-12-01T00:00:00Z', photos: [] }], ready: [], conditions: [{ id: 'good', label: 'Good' }], photos_max: 6 });
  const items = shop.blocks.flatMap((b) => (b.t === 'list' ? b.items : []));
  assert.equal(items.find((i) => i.key === 'i1')!.photoFor, 'i1');
  assert.equal(items.find((i) => i.key === 'i2')!.photoFor, undefined);
});
test('My account: own phone keys only, and money codes only for who may send money', () => {
  const k = { id: 'k1', label: 'My iPhone', tail: 'abcd', scope: 'write' as const, who: 'x', mine: true, client: null, created_at: '', expires_at: null, last_used_at: null, calls: 0, revoked_at: null };
  const keys = [k, { ...k, id: 'k2', mine: false }, { ...k, id: 'k3', client: 'Assistant' }];
  const sales = accountPage({ money: false, money_since: null, enabled: true }, keys), fin = accountPage({ money: true, money_since: null, enabled: true }, keys);
  allowed(sales);
  assert.deepEqual(acts(sales).map((a) => a.values?.id), ['k1']);
  assert.ok(!JSON.stringify(sales).includes('Money codes')); assert.match(JSON.stringify(fin), /Help, My account, Money codes/);
});

test('documents to sign: the list opens each one, a live one offers a reminder and a withdrawal, a signed one neither', () => {
  const signer = { id: 'g1', n: 0, name: 'Robin Example', email: 'robin@example.test', party: 'other' as const, party_id: null, signed_at: null, opened_at: null, link_until: null, ended: false, can_remind: true };
  const d = { id: 'd1', number: 'DOC-1001', title: 'Pickup form', state: 'sent', by: 'Pat', sent_at: '2026-12-26T15:00:00Z', any_signed: false, withdrawn_why: null, signers: [signer] } as unknown as Parameters<typeof documentPage>[0];
  const list = documentsPage([d]).blocks[0]!;
  assert.ok(list.t === 'list' && list.items[0]!.to === '/staff/documents/d1');
  const live = documentPage(d); allowed(live);
  assert.deepEqual(acts(live).map((a) => a.name), ['sign_remind', 'sign_withdraw']);
  assert.equal(acts(documentPage({ ...d, any_signed: true })).at(-1)!.fields![0]!.required, true);
  assert.deepEqual(acts(documentPage({ ...d, state: 'signed' })), []);
});
test('the Payouts page of the app has the Late tab of the website', () => assert.ok(PAYOUT_VIEWS.some(([v]) => v === 'late')));
test('an invoice: Finance writes, sends and records on the phone, Sales only read', () => {
  const doc: Invoice['doc'] = { number: 'INV-1001', version: 1, state: 'partly_paid', replaced: false, sent: true, late: false, issued_on: '2027-01-02', due_on: '2027-01-16', from: { name: 'BuyBack Program', address: '', hst_number: null }, to: { name: 'Sam Test', company: null, email: 'sam@example.test', address: null }, notes: null, hst_bps: 1300,
    lines: [{ description: 'Repair', quantity: 2, unit_cents: 5050, hst: true, amount_cents: 10100 }], subtotal_cents: 10100, hst_cents: 1313, total_cents: 11413, paid_cents: 1413, owed_cents: 10000, payments: [], pay: { etransfer: null, bank: null } };
  const inv: Invoice = { id: 'i1', may_write: true, status: 'sent', doc, items: [null], link: '/invoice/abc', draft: null, versions: [{ version: 1, issued_on: '2027-01-02', total_cents: 11413, by: 'Pat' }], payments: [{ id: 'y1', received_on: '2027-01-02', method: 'bank', amount_cents: 1413, reference: null, by: 'Pat', undone_at: null, undone_by: null, undone_why: null }],
    history: [], lead: null, partner: null, shop: [], sent_to: 'sam@example.test', mailed_at: null, reminders: 0, reminded_on: null, void_reason: null, voided_at: null, cash: false, today: '2027-01-02' };
  const form: InvoiceForm = { hst_bps: 1300, hst_on: true, hst_ready: false, due_days: 14, pay_ready: false, cash: false, pick: null, people: [], items: [{ id: 'd1', number: 'SH-1', title: 'iPhone 13', price_cents: 45000 }] };
  const names = (p: Page) => acts(p).map((a) => a.name);
  const p = invoicePage(inv, form, 'https://site.test'); allowed(p);
  assert.deepEqual(names(p), ['invoice_line_set', 'invoice_line_set', 'invoice_save', 'invoice_pay', 'invoice_pay_undo', 'invoice_resend']); // no void while money is on it
  assert.equal(p.share![0]!.text, 'https://site.test/invoice/abc');
  const draft = invoicePage({ ...inv, status: 'draft', versions: [], link: null, payments: [], doc: { ...doc, sent: false, paid_cents: 0 }, draft: { ...doc, sent: false, items: [null] } }, form, ''); allowed(draft);
  assert.ok(names(draft).includes('invoice_send') && names(draft).includes('invoice_void') && !names(draft).includes('invoice_pay')); assert.ok(draft.blocks.some((b) => b.t === 'note' && /GST\/HST number/.test(b.text)));
  assert.deepEqual(names(invoicePage({ ...inv, may_write: false }, null, '')), []);
  const list = { may_write: true, totals: { owed_cents: 10000, open: 1, late_cents: 0, late: 0, drafts: 0, paid_30d_cents: 1413 }, rows: [{ id: 'i1', number: 'INV-1001', state: 'sent' as const, late: false, changing: false, who: 'Sam Test', person: null, issued_on: null, due_on: null, total_cents: 11413, paid_cents: 1413, owed_cents: 10000, created_at: '' }] };
  allowed(invoicesPage(list, 'all', form)); assert.deepEqual(names(invoicesPage({ ...list, may_write: false }, 'all', null)), []);
  assert.deepEqual(shapeAction('invoice_line_set', { id: '11111111-1111-4111-8111-111111111111', description: 'Case', quantity: '2,5', unit_cents: '$1,250.50', hst: 'false' }), { ok: true, params: { id: '11111111-1111-4111-8111-111111111111', description: 'Case', quantity: 2.5, unit_cents: 125050, hst: false } });
  assert.equal(shapeAction('invoice_line_set', { quantity: 'two' }).ok, false);
});

test('outreach in the app: each tab offers only listed actions, and only an Admin decides', () => {
  const state = { block: 'off' as const, open_now: false, per_day: 10, from_hour: 9, until_hour: 17, follow_days: 5, batch_max: 25, today: 0 };
  const p = (o: Partial<Prospect> = {}): Prospect => ({ id: 'p1', kind: 'partner', company: 'Example Shop', place: 'Toronto', website: 'shop.example.test', email: 'info@shop.example.test', basis: 'published', found_url: 'https://shop.example.test', found_on: '2027-01-01', consent_note: null, consent_on: null, fits: 'x', status: 'ready', sent: 0, last_at: null, created_at: '2027-01-01T15:00:00Z', lead_id: null, added_by: null, queued: false, next_at: null, ...o });
  const messages = [{ step: 1, subject: 'Subject one', body: 'Body one', status: 'waiting' as const, due_at: null, sent_at: null }];
  const d: Outreach = { state, counts: { ready: 2, asked: 1, writing: 0, answers: 0, ended: 0, all: 3 }, rows: [p(), p({ id: 'p2' })], words: [{ kind: 'bulk', step: 1, subject: 's', body: 'b', updated_at: '' }], import: [{ line: 1, company: 'A', place: 'B', email: 'a@a.example.test', kind: 'bulk', ok: true, why: null }],
    batches: [{ id: 'b1', kind: 'partner', status: 'waiting', asked_at: '2027-01-01T15:00:00Z', asked_by: 'Pat', decided_at: null, decided_by: null, why: null, companies: 1, people: [{ ...p({ status: 'asked' }), messages }] }] };
  for (const view of ['list', 'add', 'approve', 'words']) for (const admin of [true, false]) {
    const page = outreachPage(d, view, admin); allowed(page);
    assert.deepEqual(page.blocks[0], { t: 'note', kind: 'warn', text: 'Nothing leaves: outreach is switched off. An Admin turns it on in Settings, Outreach.' });
    if (!admin) assert.ok(acts(page).every((a) => !a.admin), view);
  }
  const ask = outreachPage(d, 'approve', true); assert.deepEqual(acts(ask).map((a) => a.name), ['outreach_leave_out', 'outreach_decide', 'outreach_decide']); assert.match(JSON.stringify(ask), /Subject one.*Body one/);
  const one = (o: Partial<Prospect>) => { const page = outreachCompanyPage({ ...p(o), state, messages, history: [] } as Company); allowed(page); return acts(page).map((a) => a.name); };
  assert.deepEqual(one({}), ['outreach_ask', 'outreach_save', 'outreach_stop']); assert.deepEqual(one({ status: 'replied', sent: 1 }), []); assert.deepEqual(one({ status: 'stopped' }), ['outreach_again']);
});

test('the list of the monthly To do shows only what waits, and an expense says who paid and what its receipt is', () => {
  const d = { month: '2026-12-01', status: 'live' as const, statement: { lines: [], in_cents: 0, out_cents: 0 }, finalised_at: null, ...none, months: [], categories: [], expenses: [] as Expense[] };
  const open = (x: Partial<typeof d>, check = false) => moneyPage({ ...d, ...x }, { people: [], rows: [] }, '2026-12-01', new Date('2026-12-10T12:00:00Z'), null, check);
  assert.deepEqual(open({}, true).blocks.map((b) => b.t), ['note']);
  const missing = open({ waiting: { drafts: [], missing: [{ id: 'e9', spent_on: '2026-11-30', vendor: 'Courier', category: 'Shipping', amount_cents: 1250 }] } }, true);
  const list = missing.blocks.find((b) => b.t === 'list') as Extract<Block, { t: 'list' }>;
  assert.deepEqual([missing.blocks.length, list.items[0]!.receipt, list.items[0]!.lines], [2, { expense: 'e9' }, ['2026-11-30', 'Shipping', '$12.50']]);
  const names = (e: Partial<Expense>) => acts(open({ expenses: [{ ...expense, ...e }] })).map((a) => a.name).filter((n) => n !== 'expense_add');
  assert.deepEqual(names({}), ['expense_no_receipt', 'expense_remove']);
  assert.deepEqual(names({ paid_by: 'Pat Example', receipt: { id: 'd1', pdf: true } }), ['expense_paid_back', 'expense_remove']);
  assert.deepEqual(names({ paid_by: 'Pat Example', mine: true, receipt: { id: 'd1', pdf: true } }), ['expense_remove']); // a colleague records it
  assert.deepEqual(names({ paid_by: 'Pat Example', paid_back_on: '2026-12-05', no_receipt_why: 'Lost' }), ['expense_paid_back_undo']);
});
