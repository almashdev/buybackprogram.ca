import { useState } from 'react';
import { Card, Empty, Group, H1, P, Row, Screen, SearchBox } from '../../../ui';
import { useNav } from '../../../nav';
import type { ScreenProps } from '../../types';
import { Section, useLoad, useSettled } from './kit';
import { STATUS } from './logic';

type Hit = { kind: string; title: string; detail: string | null; status?: string; url: string };
const KINDS: Array<[string, string]> = [['sale', 'Sales'], ['lead', 'Leads'], ['seller', 'Sellers'], ['dispute', 'Disputes'], ['model', 'Models']];
/** /staff/search: one search for the desk. The server returns only what this role may open. */
export function StaffSearch({ query }: ScreenProps) {
  const [typed, setTyped] = useState(query.q ?? ''); const q = useSettled(typed.trim()); const { open } = useNav();
  const s = useLoad<{ q: string; hits: Hit[]; pages: Array<{ title: string; url: string }> }>(`/staff/search?q=${encodeURIComponent(q)}`), d = s.data;
  return (
    <Screen>
      <H1>Find anything</H1>
      <SearchBox label="Sale code, name, email, phone, tracking, IMEI, model" value={typed} onChange={setTyped} autoFocus />
      {s.err ? <P>{s.err}</P> : null}
      {KINDS.map(([k, title]) => { const rows = (d?.hits ?? []).filter((h) => h.kind === k); return rows.length ? <Section key={k} title={title}>{rows.map((h, i) => <Row key={h.url} title={h.title} detail={[h.status ? STATUS[h.status] ?? h.status.replace(/_/g, ' ') : null, h.detail].filter(Boolean).join(' · ') || undefined} last={i === rows.length - 1} onPress={() => open(h.url)} />)}</Section> : null; })}
      {d?.pages.length ? <Group title="Pages" items={d.pages.map((p) => ({ title: p.title, icon: 'doc' as const, onPress: () => open(p.url) }))} /> : null}
      {d && q.length > 1 && d.q === q && !d.hits.length && !d.pages.length ? <Card><Empty title="Nothing found" body="Try a sale code such as BB-7K3M9Q, or a part of the name." /></Card> : null}
      {q.length < 2 ? <P quiet>Type two letters or more.</P> : null}
    </Screen>
  );
}
