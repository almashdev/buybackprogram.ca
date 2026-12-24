import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '../../session';
import { useNav } from '../../nav';
import { Empty, H1, Note, PullActionsList, Row, SearchBox, Skeleton, useTheme } from '../../ui';
import { space } from '../../theme';
import type { ScreenProps } from '../types';
import { shortLink } from './pub';

type R = { title: string; path: string; kind: string; note: string };
/** Site search: models we buy (by name and by what people call them), the guides and the fixed pages. */
export function Search({ query }: ScreenProps) {
  const { c } = useTheme(); const { open } = useNav();
  const [q, setQ] = useState(query.q ?? ''); const [asked, setAsked] = useState(query.q ?? '');
  const [rows, setRows] = useState<R[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const run = async (text: string) => {
    const t = text.trim().slice(0, 80); setAsked(t); setErr(null);
    if (t.length < 2) return setRows(t ? [] : null);
    const r = await api.get<{ results: R[] }>('public', `/search?q=${encodeURIComponent(t)}`);
    if (r.ok) setRows(r.data.results); else { setErr(r.error); setRows([]); }
  };
  // the results follow the typing
  useEffect(() => { if (!q.trim()) { setRows(null); setAsked(''); return; } const t = setTimeout(() => { void run(q); }, 350); return () => clearTimeout(t); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<R> data={rows ?? []} keyExtractor={(r) => r.path} onRefresh={() => run(q)} actions={[{ id: 'devices', label: 'Devices' }, { id: 'guides', label: 'Guides' }]} onAction={(id) => open(id === 'devices' ? '/devices' : '/guides')}
        contentContainerStyle={{ paddingBottom: space.xl }} keyboardShouldPersistTaps="handled"
        header={<View style={{ padding: space.l, gap: space.s }}><H1>Search</H1><SearchBox label="A model or a question" value={q} onChange={setQ} onSubmit={() => run(q)} autoFocus={!query.q} />{err ? <Note kind="bad">{err}</Note> : null}</View>}
        renderItem={({ item }) => <View style={{ paddingHorizontal: space.l }}><Row title={shortLink(item.title)} detail={`${item.kind}. ${item.note}`} onPress={() => open(item.path)} /></View>}
        ListEmptyComponent={rows === null && q.trim().length >= 2 ? <Skeleton lines={4} /> : asked ? <Empty title={`Nothing found for "${asked}"`} body="Try the model name as it appears in your settings, or see every device we buy." /> : <Empty title="What do you want to sell?" body="Type a model, like iPhone 13 or Galaxy S22, or a question." />} />
    </View>
  );
}
