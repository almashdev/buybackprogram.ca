import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, Head } from '@/features/portal/ui';
import { rpc } from '@/server/db';
import { requireStaff } from '@/server/staff';
import { approve } from './actions';
import '../../portal.css';

export const metadata: Metadata = { title: 'Connect an assistant', robots: { index: false, follow: false } };
type Q = Record<string, string | undefined>;
// The sign-in page for connecting an assistant (OAuth authorization). A signed-in staff member sees which app asks,
// chooses read only or read and change, and approves; the app then acts as them, inside their role.
export default async function Authorize({ searchParams }: { searchParams: Promise<Q> }) {
  const q = await searchParams;
  const back = `/oauth/authorize?${new URLSearchParams(Object.entries(q).filter(([, v]) => typeof v === 'string') as Array<[string, string]>)}`;
  const me = await requireStaff(back);
  const c = q.client_id ? await rpc<{ name: string; redirect_uris: string[] } | null>('oauth_client_get', { p_id: q.client_id }).catch(() => null) : null;
  const okReq = c && q.response_type === 'code' && q.code_challenge_method === 'S256' && /^[A-Za-z0-9_-]{43}$/.test(q.code_challenge ?? '') && c.redirect_uris.includes(q.redirect_uri ?? '');
  return (
    <main className="portal" style={{ display: 'block', maxWidth: 560, margin: '2rem auto', padding: '0 16px' }}>
      <Head title="Connect an assistant" purpose="The assistant will act as you, with the same access your role has in the portal. Every change it makes is shown to you first and kept in the audit log." />
      {okReq ? (
        <Card title={`${c.name} asks to connect`}>
          <form action={approve}>
            {(['client_id', 'redirect_uri', 'code_challenge', 'state'] as const).map((k) => <input key={k} type="hidden" name={k} value={q[k] ?? ''} />)}
            <fieldset style={{ border: 0, padding: 0, margin: '0 0 1rem' }}><legend className="pl">What it may do as you ({me.role})</legend>
              <label style={{ display: 'block', margin: '.4rem 0' }}><input type="radio" name="scope" value="read" defaultChecked={q.scope !== 'write'} /> Read only: lists, leads, sales and prices</label>
              <label style={{ display: 'block', margin: '.4rem 0' }}><input type="radio" name="scope" value="write" defaultChecked={q.scope === 'write'} /> Read and change: notes, statuses, To dos, messages and prices, each previewed first</label></fieldset>
            <button className="pb pb--primary">Allow</button> <Link href="/staff" className="pb">Not now</Link>
          </form>
          <p className="pm" style={{ marginTop: '1rem' }}>You can turn it off any time under API and connector. Payouts and holds are never done by an assistant.</p>
        </Card>
      ) : <Card title="This link is not complete"><p className="pm">Start the connection again from the assistant. If it keeps happening, the assistant may not support secure sign-in (PKCE).</p></Card>}
    </main>
  );
}
