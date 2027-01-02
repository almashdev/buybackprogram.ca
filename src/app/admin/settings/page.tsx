import '@almash/kit/learn/learn.css';
import { AdminEmailRules, type EmailRuleRow } from '@almash/kit/ui';
import { ActForm } from '@/features/portal/Act';
import { ADMIN_TITLE, ADMIN_WORDS, offWords, ruleWords, whoGets, type ChoiceAdmin } from '@/features/email-choices/model';
import { Badge, Card, Head, Table } from '@/features/portal/ui';
import { ask, requireAdmin } from '@/server/staff';
import { rpc } from '@/server/db';
import { ruleName } from '@/lib/rule-name';
import { emailRuleSet } from '@/server/actions/heal';

interface S { key: string; value: string | number | boolean; label: string; grp: string; is_public: boolean }
const GROUPS: Record<string, string> = { site: 'Site facts and promises', pricing: 'Pricing rules', leads: 'Leads and timers', calls: 'Calls a lead can book', sales: 'Offers, routes and returns', payout: 'Payout methods and limits', invoices: 'Invoices', identity: 'ID checks and seller accounts', email: 'Email', search: 'Search', bulk: 'Bulk deals', careers: 'Careers', chat: 'Chat and the assistant', reviews: 'Reviews', games: 'Prize game', partners: 'Referral partners', outreach: 'Outreach', shop: 'Shop', risk: 'Risk and data retention', usage: 'Usage guard', access: 'Sign-in and API access', documents: 'Documents to sign' };
export default async function Settings() {
  const me = await requireAdmin('/admin/settings');
  const [rows, legal, emailRules, choices] = await Promise.all([ask<S[]>('admin_read', 'settings_list'), ask<Array<{ code: string; version: number; title: string; status: string }>>('admin_read', 'legal_list'),
    rpc<EmailRuleRow[]>('admin_email_rules_read', { p_by: me.id }), ask<ChoiceAdmin[]>('admin_read', 'mail_choices')]);
  return (
    <>
      <Head title="Settings" purpose="A change takes effect within five minutes and is recorded in the audit log." />
      <AdminEmailRules rows={emailRules.map((r) => ({ ...r, label: ruleName(r) }))} set={emailRuleSet} />
      {[...Object.entries(GROUPS), ...[...new Set(rows.map((r) => r.grp))].filter((g) => !(g in GROUPS)).map((g): [string, string] => [g, g.charAt(0).toUpperCase() + g.slice(1)])].map(([g, title]) => (
        <Card key={g} title={title}>
          {rows.filter((r) => r.grp === g).map((r) => (
            <div key={r.key} style={{ padding: '.5rem 0', borderBottom: '1px solid var(--p-line)' }}>
              <ActForm call="admin_do" name="setting_set" hidden={{ key: r.key }} label="Save" inline done="Saved.">
                <label className="pl" htmlFor={`s-${r.key}`} style={{ flex: '0 1 24rem' }}>{r.label} {r.is_public ? <Badge>shown on the site</Badge> : null}</label>
                {typeof r.value === 'boolean' ? <select id={`s-${r.key}`} name="j:value" className="pi" defaultValue={String(r.value)}><option value="true">On</option><option value="false">Off</option></select>
                  : typeof r.value === 'number' ? <input id={`s-${r.key}`} name="j:value" className="pi" inputMode="decimal" pattern="[0-9.]+" defaultValue={r.value} style={{ width: '8rem' }} />
                  : <TextSetting id={`s-${r.key}`} value={String(r.value)} />}
              </ActForm>
            </div>
          ))}
        </Card>
      ))}
      <Card title={ADMIN_TITLE} id="email-choices"><p className="pm" style={{ marginBottom: '.5rem' }}>{ADMIN_WORDS}</p>
        <Table caption="Kinds of email" rows={choices} rowKey={(r) => r.code} cols={[{ head: 'Kind', cell: (r) => <><b>{r.label}</b><br /><span className="pm">{r.emails.join(', ') || r.help}</span></> }, { head: 'Who gets it', cell: whoGets }, { head: 'Rule', cell: ruleWords }, { head: 'Switched off', cell: offWords }]} /></Card>
      <Card title="Legal texts"><p className="pm" style={{ marginBottom: '.5rem' }}>The site shows the newest approved version. A draft is shown until one is approved. Approve only after the lawyer has reviewed the wording.</p>
        {legal.map((l) => <div key={`${l.code}${l.version}`} style={{ display: 'flex', gap: '1rem', alignItems: 'center', padding: '.4rem 0' }}><span>{l.title}, version {l.version}</span><Badge tone={l.status === 'approved' ? 'ok' : 'warm'}>{l.status}</Badge>
          {l.status === 'draft' ? <ActForm call="admin_do" name="legal_approve" hidden={{ code: l.code, 'n:version': String(l.version) }} label="Approve" inline confirm="Approve this wording for the public site?" /> : null}</div>)}</Card>
    </>
  );
}
// A text setting is sent as plain text, so the kind in the database stays a string.
function TextSetting({ id, value }: { id: string; value: string }) {
  return <input id={id} name="value" className="pi" defaultValue={value} style={{ flex: '1 1 18rem' }} maxLength={300} />;
}
