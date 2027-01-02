import 'server-only';
import { appChoices, readPicked, type Choices } from '@/features/email-choices/model';
import { rpc } from '@/server/db';
import { store } from '@/server/files';
import { shopPhotoResponse } from '@/server/shop';
import { signDocs } from '@/server/sign-docs';
import { once, ownerOf } from '@/server/uploads';
import { env } from '@/lib/env';
import { VIEWS, isDay, isView, ledgerCsv, ledgerTables } from '@/features/ledger/ledger';
import { isView as isInvoiceView, type Form as InvoiceForm, type Invoice, type List as InvoiceList } from '@/features/invoices/doc';
import { STAFF_TOPICS, topicLabel } from '@/features/push/topics';
import { MobileError, type Ctx, type Handler } from '../registry';
import { UUID } from '../contract';
import type { DocRow, DocView } from '@almash/kit/sign-docs';
import type { AgentOverview } from '@almash/kit/agents';
import { accountingPage, agentsPage, alertsPage, dataChecksPage, type CheckRow, commissionsPage, connectPage, accountPage, type AccountData, disputePage, disputesPage, documentPage, documentsPage, identityPage, invoicePage, invoicesPage, moneyPage, payoutsCsv, payoutsPage, reviewsPage, riskPage, shopPage, PAYOUT_VIEWS,
  type AlertRow, type ApiKey, type Banks, type Code, type CommissionsData, type DisputeRow, type IdCheck, type MoneyData, type Pack, type PartnerOwed, type PayoutsData, type Review, type RiskRow, type ShopData, type Tips } from './staff-ops-pages';
import { companiesCsv } from '@/features/outreach/csv';
import { viewOf, type Company, type Outreach } from '@/features/outreach/words';
import { outreachCompanyPage, outreachPage } from './staff-ops-outreach';
import { isMonth, monthOf, shapeAction } from './staff-ops-shape';
import { isView as isStatementView, type List as StatementList, type StaffStatement } from '@/features/partner-statements/doc';
import type { View as RunView } from '@/features/payout-run/run';
import { payoutRunPage, statementPage, statementsPage } from './staff-ops-payrun';
import type { Page } from './staff-ops-model';
import { elevateHandlers } from './elevate-routes';

// The staff pages of the website (Finance, risk, alerts, shop, reviews and the rest) for the app. Every read and every action is
// the same database call the website's page or form makes, as this staff member: the database checks the role and refuses in
// plain words, so nothing here widens what a role may see or do. Payouts above the Finance limit and their approval stay on the
// website (a second person, an Admin).
const noPage = () => new MobileError('That page was not found.', 'not_found', 404);
const whoami = (c: Ctx) => c.asStaff<{ id: string; role: string; owner?: boolean; name: string | null }>('staff_read', 'whoami');
const q = (c: Ctx, k: string) => c.query.get(k) ?? undefined;

const PAGES: Record<string, (c: Ctx) => Promise<Page>> = {
  alerts: async (c) => alertsPage(await c.asStaff<{ unread: number; rows: AlertRow[] }>('staff_read', 'alerts_list')),
  identity: async (c) => identityPage(await c.asStaff<IdCheck[]>('staff_read', 'identity_queue')),
  money: async (c) => {
    const month = isMonth(q(c, 'month')) ? q(c, 'month')! : monthOf(new Date());
    const [d, tips, me] = await Promise.all([c.asStaff<MoneyData>('staff_read', 'money_view', { month }), c.asStaff<Tips>('staff_read', 'tips_report').catch(() => ({ people: [], rows: [] }) as Tips), whoami(c)]);
    return moneyPage(d, tips, month, new Date(), { id: me.id, role: me.role }, q(c, 'show') === 'check' && !isMonth(q(c, 'month')));
  },
  payouts: async (c) => {
    const view = PAYOUT_VIEWS.some(([v]) => v === q(c, 'view')) ? q(c, 'view')! : 'open';
    const [me, d, banks, all, partners] = await Promise.all([whoami(c), c.asStaff<PayoutsData>('staff_read', 'payouts_list', { view: view === 'days' || view === 'banks' ? 'sent' : view }),
      view === 'banks' ? c.asStaff<Banks>('staff_read', 'payout_banks') : Promise.resolve(null),
      view === 'open' ? c.asStaff<{ rows: Array<Record<string, string | number | null>> }>('staff_read', 'payouts_list', { view: 'all' }).catch(() => null) : Promise.resolve(null),
      view === 'open' ? c.asStaff<PartnerOwed[]>('staff_read', 'payout_partners') : Promise.resolve([])]);
    return payoutsPage(d, view, banks, all ? payoutsCsv(all.rows) : null, { id: me.id, role: me.role }, partners);
  },
  commissions: async (c) => {
    const month = isMonth(q(c, 'month')) ? q(c, 'month')! : monthOf(new Date());
    const [me, d] = await Promise.all([whoami(c), c.asStaff<CommissionsData>('staff_read', 'commissions_view', { month })]);
    return commissionsPage(d, month, { id: me.id, role: me.role });
  },
  disputes: async (c) => disputesPage(await c.asStaff<DisputeRow[]>('staff_read', 'disputes')),
  dispute: async (c) => {
    const id = q(c, 'id');
    if (!id || !UUID.test(id)) throw noPage();
    const p = await c.asStaff<Pack | null>('staff_read', 'dispute_pack', { id });
    if (!p) throw noPage();
    return disputePage(p);
  },
  documents: async (c) => documentsPage(await c.asStaff<DocRow[]>('staff_read', 'sign_docs', {})),
  document: async (c) => {
    const id = q(c, 'id');
    if (!id || !UUID.test(id)) throw noPage();
    return documentPage(await c.asStaff<DocView>('staff_read', 'sign_doc', { id }));
  },
  // Finance and Admin write them; Sales read the ones of their own leads (the database decides which)
  invoices: async (c) => {
    const view = isInvoiceView(q(c, 'view')) ? q(c, 'view')! : 'all', d = await c.asStaff<InvoiceList>('staff_read', 'invoices', { view });
    return invoicesPage(d, view, d.may_write ? await c.asStaff<InvoiceForm>('staff_read', 'invoice_form', {}) : null);
  },
  invoice: async (c) => {
    const id = q(c, 'id');
    if (!id || !UUID.test(id)) throw noPage();
    const i = await c.asStaff<Invoice>('staff_read', 'invoice', { id });
    return invoicePage(i, i.may_write ? await c.asStaff<InvoiceForm>('staff_read', 'invoice_form', { id }) : null, env.appUrl);
  },
  partner_statements: async (c) => { const view = isStatementView(q(c, 'view')) ? q(c, 'view')! : 'open'; return statementsPage(await c.asStaff<StatementList>('staff_read', 'partner_statements', { view }), view); },
  partner_statement: async (c) => {
    const id = q(c, 'id'), [me, s] = await Promise.all([whoami(c), id && UUID.test(id) ? c.asStaff<StaffStatement | null>('staff_read', 'partner_statement_get', { id }) : null]);
    if (!s) throw noPage();
    return statementPage(s, me.role, env.appUrl);
  },
  payout_run: async (c) => payoutRunPage(await c.asStaff<RunView>('staff_read', 'payout_run_view', UUID.test(q(c, 'run') ?? '') ? { run: q(c, 'run') } : {})),
  risk: async (c) => riskPage(await c.asStaff<{ rows: RiskRow[]; flagged: number; waiting: number }>('staff_read', 'risk_list')),
  reviews: async (c) => {
    const [me, r, codes] = await Promise.all([whoami(c), c.asStaff<{ rows: Review[]; stats: { published: number; pending: number; hidden: number; average: number | null; asked: number } }>('staff_read', 'reviews_list'), c.asStaff<Code[]>('staff_read', 'bonus_codes_list')]);
    return reviewsPage(r, codes, { id: me.id, role: me.role });
  },
  outreach: async (c) => { const view = viewOf(q(c, 'view')); const [me, d] = await Promise.all([whoami(c), c.asStaff<Outreach>('staff_read', 'outreach_board', { view })]); return outreachPage(d, view, me.role === 'admin'); },
  outreach_company: async (c) => { const id = q(c, 'id'), p = id && UUID.test(id) ? await c.asStaff<Company | null>('staff_read', 'outreach_get', { id }) : null; if (!p) throw noPage(); return outreachCompanyPage(p); },
  data_checks: async (c) => { const [me, d] = await Promise.all([whoami(c), c.asStaff<{ sellers: CheckRow[]; sales: CheckRow[] }>('staff_read', 'data_checks')]); return dataChecksPage(d, me.role !== 'intake'); },
  agents: async (c) => agentsPage(await rpc<AgentOverview>('agent_overview', { p_staff: c.staff!.staff_id })),
  shop: async (c) => shopPage(await c.asStaff<ShopData>('staff_read', 'resale_list')),
  connect: async (c) => connectPage(await c.asStaff<{ rows: ApiKey[]; enabled: boolean }>('staff_read', 'api_keys_list'), `${env.appUrl}/api/mcp`),
  account: async (c) => { const [a, k] = await Promise.all([c.asStaff<AccountData & Record<string, unknown>>('staff_read', 'staff_account'), c.asStaff<{ rows: ApiKey[] }>('staff_read', 'api_keys_list')]); return accountPage(a, k.rows); },
  accounting: async (c) => {
    const view = isView(q(c, 'view') ?? '') ? q(c, 'view')! : 'tb';
    const from = q(c, 'from'), to = q(c, 'to'), account = q(c, 'account');
    const ask = { view, ...(isDay(from ?? '') ? { from } : {}), ...(isDay(to ?? '') ? { to } : {}), ...(account && /^\d{4}$/.test(account) ? { account } : {}) };
    const [me, d] = await Promise.all([whoami(c), c.asStaff<Record<string, unknown>>('staff_read', 'accounting', ask)]);
    return accountingPage(VIEWS as Record<string, string>, view, d, ledgerTables(d), ledgerCsv(ledgerTables(d, true)), { from, to, account: 'account' in ask ? ask.account : undefined }, me.role);
  }
};

const MAX_FILE = 6 * 1024 * 1024;
const dataUri = (type: string, body: Uint8Array) => `data:${type};base64,${Buffer.from(body).toString('base64')}`;

export const staffOpsHandlers: Handler[] = [
  ...elevateHandlers,
  // Who this phone key is, and which portals it opens (the app reads this at start).
  { method: 'GET', pattern: '/staff/ops/page/:name', auth: 'staff', perMinute: 90, run: async (c) => {
    const build = Object.prototype.hasOwnProperty.call(PAGES, c.params.name!) ? PAGES[c.params.name!]! : null;
    if (!build) throw noPage();
    return build(c);
  } },
  // One action from a staff form: only the actions in staff-ops-shape.ts ACTIONS, with their values shaped like the website's forms.
  { method: 'POST', pattern: '/staff/ops/do', auth: 'staff', perMinute: 60, write: true, run: async (c) => {
    const b = (c.body && typeof c.body === 'object' ? c.body : {}) as { name?: unknown; values?: unknown };
    // a pasted list is longer than a text field and is read here, as the website does (0177)
    if (b.name === 'outreach_import_look') {
      const v = (b.values && typeof b.values === 'object' ? b.values : {}) as { csv?: unknown; checked?: unknown }, r = companiesCsv(String(v.csv ?? '').slice(0, 400_000), v.checked === true);
      if (!r.ok) throw new MobileError(r.message, 'bad_request', 400);
      return c.asStaff('staff_do', b.name, { rows: r.rows });
    }
    const s = shapeAction(typeof b.name === 'string' ? b.name : '', b.values);
    if (!s.ok) throw new MobileError(s.message, 'bad_request', 400);
    if (b.name === 'agent_ask' || b.name === 'agent_cancel') return rpc('agent_desk_do', { p_staff: c.staff!.staff_id, p_action: b.name.slice(6), p: s.params });
    // a document to sign (0144): the email goes out with the change, and staff read at once when it cannot
    if (b.name === 'sign_remind' || b.name === 'sign_withdraw') {
      const d = await signDocs.act({ id: c.staff!.staff_id, aal: 'aal2' }, String(s.params.id ?? ''), { ...s.params, what: b.name.slice(5) });
      if (!d.ok) throw new MobileError(d.message, 'refused', d.status);
      if (d.lost?.length) throw new MobileError(`Saved, but the email to ${d.lost.join(' and ')} did not go out. Check the address.`, 'refused', 422);
      return { ok: true };
    }
    const run = () => c.asStaff('staff_do', b.name as string, s.params), key = c.headers.get('idempotency-key');
    // a listing that waited for its photos carries a key (REQ-112): the same one sent twice is done once
    return key ? once(key, ownerOf.staff(c.staff!.staff_id), 'step', async () => { await run(); return { ok: true }; }) : run();
  } },
  // An image the page shows (an ID to review, a dispute photo, a shop photo), as a data address: the database decides who may open it.
  { method: 'GET', pattern: '/staff/ops/file/:id', auth: 'staff', perMinute: 120, run: async (c) => {
    const id = c.params.id!;
    if (!UUID.test(id)) throw noPage();
    if (c.query.get('shop') === '1') {
      const r = await shopPhotoResponse(id, c.staff!.staff_id);
      if (!r.ok) throw noPage();
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes.length > MAX_FILE) throw new MobileError('That picture is too large to show here.', 'refused', 422);
      return { uri: dataUri(r.headers.get('content-type') ?? 'image/jpeg', bytes) };
    }
    const d = await rpc<{ key: string; content_type: string } | null>('document_open', { p_id: id, p_staff: c.staff!.staff_id, p_seller: null, p_sale_token: null });
    const file = d ? await store().get(d.key) : null;
    if (!d || !file || !d.content_type.startsWith('image/')) throw noPage();
    if (file.body.length > MAX_FILE) throw new MobileError('That picture is too large to show here.', 'refused', 422);
    return { uri: dataUri(d.content_type, file.body) };
  } },
  // Phone alert choices for this staff member (the same tables and topics as the website's alert settings).
  { method: 'GET', pattern: '/staff/ops/push-state', auth: 'staff', perMinute: 60, run: async (c) => {
    const token = c.query.get('token');
    const state = await rpc<{ role: 'staff'; all: string[]; topics: string[]; chosen: boolean; this_device: boolean; devices: Array<{ id: string; device: string; platform: string; created_at: string; last_sent_at: string | null; this: boolean }> }>('push_state', { p: { staff_id: c.staff!.staff_id, token: token ? token.slice(0, 4096) : null } });
    return { ...state, labels: Object.fromEntries(STAFF_TOPICS.map((t) => [t, topicLabel('staff', t)])) };
  } },
  { method: 'POST', pattern: '/staff/ops/push-topics', auth: 'staff', perMinute: 30, run: async (c) => {
    const t = (c.body as { topics?: unknown } | null)?.topics;
    const topics = Array.isArray(t) ? t.filter((x): x is string => typeof x === 'string' && (STAFF_TOPICS as readonly string[]).includes(x)).slice(0, 12) : null;
    if (!topics) throw new MobileError('Choose the alerts you want.', 'bad_request', 400);
    return rpc('push_set_topics', { p: { staff_id: c.staff!.staff_id, topics } });
  } },
  // the emails this staff member chooses (0180), through the door like the website
  { method: 'GET', pattern: '/staff/ops/emails', auth: 'staff', perMinute: 60, run: async (c) => appChoices(await c.asStaff<Choices>('staff_read', 'my_emails')) },
  { method: 'POST', pattern: '/staff/ops/emails', auth: 'staff', perMinute: 60, run: async (c) => {
    const choices = readPicked((c.body as { choices?: unknown } | null)?.choices);
    if (!choices) throw new MobileError('Choose from the list.', 'bad_request', 400);
    return appChoices(await c.asStaff<Choices>('staff_do', 'my_emails_save', { choices, from: 'app' }));
  } },
  { method: 'POST', pattern: '/staff/ops/push-device-remove', auth: 'staff', perMinute: 30, run: async (c) => {
    const id = (c.body as { id?: unknown } | null)?.id;
    if (typeof id !== 'string' || !UUID.test(id)) throw new MobileError('That phone was not found.', 'not_found', 404);
    return rpc('push_unregister', { p: { staff_id: c.staff!.staff_id, token: null, id } });
  } }
];
