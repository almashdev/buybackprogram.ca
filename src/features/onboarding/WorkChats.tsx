import { ActForm } from '@/features/portal/Act';
import { Badge, Card } from '@/features/portal/ui';
import { settle } from '@/lib/settle';
import { ask } from '@/server/staff';
import { CopyTag } from './CopyTag';

interface Chats { tag: string; admin: boolean; groups: Array<{ grp: 'team' | 'sales'; title: string; url: string | null; joined_at: string | null }> }

// The Work chats step of onboarding (ported from CarmaCars release 48): every work conversation happens in the group
// chats, never in private messages. Each group's invite link, the member tag written for this person ("Name - Role")
// with a copy button, and two ticks: joined, and the tag set. Sales see the Sales group too (and anyone who passed the
// Sales academy). Shown until every group is confirmed.
export async function WorkChats() {
  const c = await settle(ask<Chats>('staff_read', 'work_chats'), null, 'work chats');
  // a group without its link cannot be joined yet: only an Admin, who can add it, sees it
  const groups = c?.groups.filter((g) => g.url || c.admin) ?? [];
  if (!c || groups.every((g) => g.joined_at)) return null;
  return (
    <Card title="Join the work chats" warn>
      <p className="pm" style={{ marginBottom: '.75rem' }}>All work talk happens in the group chats, never in private messages. Join each group, then set your member tag in it so everyone knows who you are.</p>
      {groups.map((g) => (
        <div key={g.grp} style={{ padding: '.6rem 0', borderTop: '1px solid var(--p-line)' }}>
          <p style={{ fontWeight: 600 }}>{g.title} {g.joined_at ? <Badge tone="ok">done</Badge> : null}</p>
          {g.url ? <p className="pm"><a href={g.url} target="_blank" rel="noopener noreferrer">Open the {g.title} invite in WhatsApp</a></p>
            : <p className="pm">{'The invite link is not set yet. Add it in Admin, Settings (whatsapp_' + g.grp + '_group_url).'}</p>}
          <p className="pm" style={{ margin: '.4rem 0' }}>Your member tag in this group (WhatsApp, the group name, your name, Member tag):</p>
          <CopyTag tag={c.tag} />
          {!g.joined_at && g.url ? <div style={{ marginTop: '.5rem' }}><ActForm call="staff_do" name="work_chat_confirm" hidden={{ grp: g.grp }} label="Confirm" inline done="Saved.">
            <label className="pm"><input type="checkbox" name="b:joined" /> I joined the {g.title}</label>
            <label className="pm"><input type="checkbox" name="b:tag_set" /> I set my member tag</label>
          </ActForm></div> : null}
        </div>
      ))}
    </Card>
  );
}
