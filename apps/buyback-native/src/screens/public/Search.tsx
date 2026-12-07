import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '../../session';
import { useNav } from '../../nav';
import { Button, Empty, Field, Note, PullActionsList, Row, Skeleton, useTheme } from '../../ui';
import { space } from '../../theme';
import type { ScreenProps } from '../types';

type R = { title: string; path: string; kind: string; note: string };
/** Site search: models we buy (by name and by what people call them), the guides and the fixed pages. */
export function Search({ query }: ScreenProps) {
  const { c } = useTheme(); const { open } = useNav();
  const [q, setQ] = useState(query.q ?? ''); const [asked, setAsked] = useState(query.q ?? '');
  const [rows, setRows] = useState<R[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const run = async (text: string) => {
    const t = text.trim().slice(0, 80); setAsked(t); setErr(null);
    if (t.length < 2) return setRows(t ? [] : null);
    setRows(null);
    const r = await api.get<{ results: R[] }>('public', `/search?q=${encodeURIComponent(t)}`);
    if (r.ok) setRows(r.data.results); else { setErr(r.error); setRows([]); }
  };
  useEffect(() => { if (asked) run(asked); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<R> data={rows ?? []} keyExtractor={(r) => r.path} onRefresh={() => run(q)} hasSearch actions={[{ id: 'devices', label: 'Devices' }, { id: 'guides', label: 'Guides' }]} onAction={(id) => open(id === 'devices' ? '/devices' : '/guides')}
        contentContainerStyle={{ padding: space.l, gap: space.s }} keyboardShouldPersistTaps="handled"
        header={<View style={{ padding: space.l, gap: space.s }}><Field label="Search the site" value={q} onChangeText={setQ} placeholder="For example: iPad Air" maxLength={80} returnKeyType="search" onSubmitEditing={() => run(q)} /><Button title="Search" onPress={() => run(q)} />{err ? <Note kind="bad">{err}</Note> : null}</View>}
        renderItem={({ item }) => <Row title={item.title} detail={`${item.kind}. ${item.note}`} onPress={() => open(item.path)} />}
        ListEmptyComponent={rows === null && asked.length >= 2 ? <Skeleton lines={4} /> : asked ? <Empty title={`Nothing found for "${asked}"`} body="Try the model name as it appears in your settings, or see every device we buy." /> : <Empty title="Search" body="Type a model, like iPhone 13 or Galaxy S22, or a question." />} />
    </View>
  );
}
