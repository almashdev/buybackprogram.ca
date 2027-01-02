// The connector's tools: each is one door call, made as the person whose key or connection it is, so the database
// applies their role exactly as in the portal. A change is never made on the first call: that returns a preview and a
// preview id; the change happens only when the same call is repeated with confirm: true and that id. Money (payouts,
// clearing a hold) is not offered here; those stay in the portal with the second step.
type Json = Record<string, unknown>;
export interface Tool { name: string; title: string; description: string; call: 'staff_read' | 'staff_do' | 'admin_read'; door: string; write: boolean; input: Json; required?: string[]; preview?: (a: Json) => string; /** it writes to a seller, so it asks first why no agent can */ why?: boolean }
const id = { type: 'string', description: 'The record id (a UUID) from a list call.' };
const S = (description: string, extra: Json = {}) => ({ type: 'string', description, ...extra });

export const TOOLS: Tool[] = [
  { name: 'today', title: 'Today at a glance', description: 'Counts for the day: leads in the pool, To dos, alerts, devices on the intake bench and payouts due.', call: 'staff_read', door: 'today', write: false, input: {} },
  { name: 'leads_list', title: 'List leads', description: 'Leads, hottest first. scope: mine (default), pool (unclaimed) or all (Admin).', call: 'staff_read', door: 'leads_list', write: false, input: { scope: S('mine, pool or all', { enum: ['mine', 'pool', 'all'] }) } },
  { name: 'lead_get', title: 'Read one lead', description: 'One lead with its device, quote, notes and history.', call: 'staff_read', door: 'lead_get', write: false, input: { id }, required: ['id'] },
  { name: 'sales_list', title: 'List sales', description: 'Sales, newest first. view: open (default) or done; q searches the code, name or email.', call: 'staff_read', door: 'sales_list', write: false, input: { view: S('open or done', { enum: ['open', 'done'] }), q: S('Search text') } },
  { name: 'sale_get', title: 'Read one sale', description: 'One sale with its devices, offer, messages and status.', call: 'staff_read', door: 'sale_get', write: false, input: { id }, required: ['id'] },
  { name: 'prices_list', title: 'Price table', description: 'Today\'s price table by model, storage and condition.', call: 'staff_read', door: 'prices_list', write: false, input: { type: S('Device type, for example iphone or ipad') } },
  { name: 'quotes_list', title: 'Recent quotes', description: 'Quotes visitors got from the estimator, newest first.', call: 'staff_read', door: 'quotes_list', write: false, input: {} },
  { name: 'todos_list', title: 'To dos', description: 'Open To dos for you (Admin sees everyone\'s).', call: 'staff_read', door: 'todos_list', write: false, input: {} },
  { name: 'chats_list', title: 'Chats', description: 'Website chats waiting for a person, newest first.', call: 'staff_read', door: 'chats_list', write: false, input: {} },
  { name: 'business_list', title: 'Business enquiries', description: 'Company enquiries and bulk deals, newest first.', call: 'staff_read', door: 'business_list', write: false, input: {} },
  { name: 'payouts_list', title: 'Payouts', description: 'Payouts due, waiting for approval and sent (Finance and Admin).', call: 'staff_read', door: 'payouts_list', write: false, input: { view: S('due, approve, days or sent') } },
  { name: 'risk_list', title: 'Risk holds', description: 'Devices held after their IMEI check (Finance and Admin).', call: 'staff_read', door: 'risk_list', write: false, input: {} },
  { name: 'usage', title: 'Usage today', description: 'Every limited service against its daily limit, with the cost (Admin).', call: 'admin_read', door: 'usage_view', write: false, input: {} },
  // connector evidence reads (0066; CarmaCars r50 3870): files come back as links signed for ten minutes, bound to the person
  { name: 'comms_get', title: 'Read a conversation', description: 'Everything said with a seller on a sale or a lead: calls on the shared line (times, answered, who), texts, notes, sale messages, website chats, emails received and sent (subject and status, never an address). Calls are not recorded. Sales: only leads and sales they hold.', call: 'staff_read', door: 'cx_comms', write: false, input: { sale_id: S('The sale id (a UUID)'), lead_id: S('Or the lead id (a UUID)') } },
  { name: 'id_checks_list', title: 'ID checks', description: 'ID checks with their status, who decided and when, and the ID images as signed links (Finance and Admin; each opening is in the audit log). Filter by status or sale_id.', call: 'staff_read', door: 'cx_id_checks', write: false, input: { status: S('pending, approved or rejected', { enum: ['pending', 'approved', 'rejected'] }), sale_id: S('A sale id') } },
  { name: 'tax_records', title: 'GST/HST records', description: 'Expenses with their GST/HST, shop sales with the GST/HST inside the price, and invoices with theirs, for a date range (default this month), with totals paid and collected (Finance and Admin).', call: 'staff_read', door: 'cx_tax', write: false, input: { from: S('First day, YYYY-MM-DD'), to: S('Last day, YYYY-MM-DD') } },
  { name: 'sale_photos', title: 'Photos of a sale', description: 'The device, intake and test photos of a sale, as links signed for ten minutes.', call: 'staff_read', door: 'cx_photos', write: false, input: { sale_id: S('The sale id (a UUID)') }, required: ['sale_id'] },
  { name: 'lead_note_add', title: 'Add a note to a lead', description: 'Adds a note to a lead\'s history.', call: 'staff_do', door: 'lead_note_add', write: true, input: { id, body: S('The note, in plain words') }, required: ['id', 'body'],
    preview: (a) => `Add this note to lead ${a.id}: "${String(a.body).slice(0, 200)}"` },
  { name: 'lead_set_status', title: 'Change a lead\'s status', description: 'new, contacted, qualified, quoted, won, lost (with a reason) or spam.', call: 'staff_do', door: 'lead_set_status', write: true,
    input: { id, status: S('The new status', { enum: ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'] }), reason: S('Why, required for lost') }, required: ['id', 'status'],
    preview: (a) => `Set lead ${a.id} to "${a.status}"${a.reason ? ` because: ${a.reason}` : ''}` },
  { name: 'todo_add', title: 'Add a To do', description: 'Adds a To do (for yourself unless an Admin names someone).', call: 'staff_do', door: 'todo_add', write: true, input: { title: S('What to do'), due: S('Due date, YYYY-MM-DD'), detail: S('More detail') }, required: ['title'],
    preview: (a) => `Add the To do "${a.title}"${a.due ? `, due ${a.due}` : ''}` },
  { name: 'todo_close', title: 'Close a To do', description: 'Marks a To do as done.', call: 'staff_do', door: 'todo_close', write: true, input: { id }, required: ['id'], preview: (a) => `Close To do ${a.id}` },
  { name: 'sale_message_send', title: 'Write to a seller', description: 'Sends a message on a sale; the seller gets it by email and in their account.', call: 'staff_do', door: 'sale_message_send', write: true, why: true, input: { id, body: S('The message') }, required: ['id', 'body'],
    preview: (a) => `Send this message on sale ${a.id}: "${String(a.body).slice(0, 300)}"` },
  { name: 'chat_reply', title: 'Answer a chat', description: 'Answers a website chat as you.', call: 'staff_do', door: 'chat_reply', write: true, why: true, input: { id, body: S('The answer') }, required: ['id', 'body'],
    preview: (a) => `Answer chat ${a.id}: "${String(a.body).slice(0, 300)}"` },
  { name: 'price_set', title: 'Set a price', description: 'Sets one price in the price table (whole dollars, in cents). Pages and the estimator use it within minutes.', call: 'staff_do', door: 'price_set', write: true,
    input: { model: S('Model slug, for example iphone-13'), storage: S('For example 128GB'), condition: S('like_new, good, fair or broken'), price_cents: { type: 'integer', description: 'Price in cents, whole dollars' } }, required: ['model', 'storage', 'condition', 'price_cents'],
    preview: (a) => `Set ${a.model} ${a.storage} in ${a.condition} condition to $${Number(a.price_cents) / 100}` },
];

const WHY_ASK = 'Why none of our agents can send this, in a sentence (20 characters or more). The agents answer sellers; when one of them can, ask it in the portal under Agents instead.';
/** A tool that writes to a seller first asks why no agent can do it. The words to send back when that is missing, or null. */
export const whyMissing = (t: Tool, a: Json): string | null => (t.why && String(a.why_not_agent ?? '').trim().length < 20 ? `Nothing was sent. Say in why_not_agent ${WHY_ASK.charAt(0).toLowerCase()}${WHY_ASK.slice(1)}` : null);

/** The MCP tools/list entry for a tool: every write takes confirm and preview_id as well. */
export function listEntry(t: Tool) {
  const props = { ...t.input, ...(t.why ? { why_not_agent: S(WHY_ASK) } : {}), ...(t.write ? { confirm: { type: 'boolean', description: 'Leave out to get a preview. Set true, with preview_id, to make the change.' }, preview_id: S('The id the preview gave') } : {}) };
  return { name: t.name, title: t.title, description: t.description + (t.write ? ' Changes: the first call returns a preview; call again with confirm true and the preview_id to make the change.' : ''),
    inputSchema: { type: 'object', properties: props, required: [...(t.required ?? []), ...(t.why ? ['why_not_agent'] : [])], additionalProperties: false }, annotations: { readOnlyHint: !t.write, destructiveHint: false } };
}
/** The arguments a tool passes to the door: only the ones it declares, as given. */
export function doorArgs(t: Tool, a: Json): Json { return Object.fromEntries(Object.keys(t.input).filter((k) => a[k] !== undefined).map((k) => [k, a[k]])); }

/** File references in a read ({"_file": "<document id>"}), swapped for links by the caller. */
export function fileIds(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) for (const x of v) fileIds(x, out);
  else if (v && typeof v === 'object') {
    const f = (v as { _file?: unknown })._file;
    if (typeof f === 'string' && /^[0-9a-f-]{36}$/.test(f)) out.push(f);
    else for (const x of Object.values(v)) fileIds(x, out);
  }
  return out;
}
export function swapFiles(v: unknown, links: Record<string, string>): unknown {
  if (Array.isArray(v)) return v.map((x) => swapFiles(x, links));
  if (v && typeof v === 'object') {
    const f = (v as { _file?: unknown })._file;
    if (typeof f === 'string' && links[f]) return { link: links[f], expires_in_minutes: 10 };
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swapFiles(x, links)]));
  }
  return v;
}
