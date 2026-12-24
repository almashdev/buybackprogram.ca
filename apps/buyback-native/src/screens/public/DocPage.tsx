import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../session';
import { useNav } from '../../nav';
import { Button, Empty, Field, H2, Note, P, PullActionsList, Pressy, Skeleton, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { ScreenProps } from '../types';
import { BlockView, useGo } from './Blocks';
import { blockAnchor, findModels, isRedirect, type Block, type PageDoc } from './pub';

type State = { s: 'loading' } | { s: 'ok'; doc: PageDoc } | { s: 'err'; msg: string; offline: boolean; missing: boolean };

/** Any page of the site made of words, pictures and forms: the server builds its blocks from the same data as the site page, and one renderer draws them. */
export function DocPage({ path, query, find }: ScreenProps & { find?: { label: string; none: string } }) {
  const { c } = useTheme(); const { open, depth } = useNav();
  const [st, setSt] = useState<State>({ s: 'loading' });
  const [typed, setTyped] = useState('');
  const list = useRef<{ scrollToIndex: (o: { index: number; animated: boolean }) => void } | null>(null);
  const full = `${path}${query && Object.keys(query).length ? '' : ''}`;
  const load = useCallback(async () => {
    let at = full;
    for (let hop = 0; hop < 4; hop++) {
      const r = await api.get<{ redirect: string } | PageDoc>('public', `/page?path=${encodeURIComponent(at)}`);
      if (!r.ok) return setSt({ s: 'err', msg: r.error, offline: r.code === 'offline', missing: r.code === 'not_found' });
      if (isRedirect(r.data)) { at = r.data.redirect; continue; }
      return setSt({ s: 'ok', doc: r.data });
    }
    setSt({ s: 'err', msg: 'That page moved too many times.', offline: false, missing: false });
  }, [full]);
  useEffect(() => { setSt({ s: 'loading' }); load(); }, [load]);
  const blocks: Block[] = st.s === 'ok' ? st.doc.blocks : [];
  const onAnchor = (id: string) => { const k = blocks.findIndex((b) => blockAnchor(b) === id); if (k >= 0) list.current?.scrollToIndex({ index: k, animated: true }); else if (id) open('/'); };
  const go = useGo(onAnchor);
  const act = (id: string) => (id === 'quote' ? go('/') : id === 'search' ? open('/search') : open('/contact'));
  if (st.s === 'loading') return <View style={{ flex: 1, padding: space.l, backgroundColor: c.bg }}><Skeleton lines={6} /></View>;
  if (st.s === 'err') return (
    <View style={{ flex: 1, padding: space.l, gap: space.m, backgroundColor: c.bg }}>
      {st.missing ? <Empty title="Page not found" body="That page is not here. Try the search, or see the devices we buy." /> : <><H2>{st.offline ? 'No connection' : 'This page did not load'}</H2><Note kind="bad">{st.msg}</Note></>}
      {st.missing ? <><Button title="Search" onPress={() => open('/search')} /><Button kind="quiet" title="The devices we buy" onPress={() => open('/devices')} /></> : <Button title="Try again" onPress={() => { setSt({ s: 'loading' }); load(); }} />}
    </View>
  );
  const trail = st.doc.trail ?? []; const shown = find ? findModels(st.doc.blocks, typed) : st.doc.blocks;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<Block> {...({ ref: list } as object)} data={shown} keyExtractor={(b, i) => `${i}${b.t}`} onRefresh={load} hasSearch onSearch={() => open('/search')}
        actions={[{ id: 'quote', label: 'Get a quote' }, { id: 'search', label: 'Search' }, { id: 'contact', label: 'Contact' }]} onAction={act}
        contentContainerStyle={{ padding: space.l, gap: space.m }} keyboardShouldPersistTaps="handled" onScrollToIndexFailed={() => {}}
        header={<>{trail.length && depth >= 0 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, paddingHorizontal: space.l, paddingTop: space.s }}>{trail.map((t) => <Pressy key={t.to} role="link" label={t.label} onPress={() => go(t.to)}><Text style={{ color: c.accentInk, fontSize: type.small, textDecorationLine: 'underline' }}>{t.label}</Text></Pressy>)}</View> : null}{find ? <View style={{ paddingHorizontal: space.l, paddingTop: space.s }}><Field label={find.label} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} returnKeyType="search" /></View> : null}</>}
        renderItem={({ item, index }) => <BlockView b={item} i={index} path={st.doc.path} go={go} />}
        ListEmptyComponent={<P quiet>{typed ? find?.none : 'Nothing here yet.'}</P>} />
    </View>
  );
}
