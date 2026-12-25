import { useCallback, useEffect, useRef, useState } from 'react';
import { View, type FlatList } from 'react-native';
import { api } from '../../session';
import { useNav } from '../../nav';
import { Button, Empty, Field, P, PullActionsList, Skeleton, Trouble, useTheme } from '../../ui';
import { space } from '../../theme';
import type { ScreenProps } from '../types';
import { BlockView, useGo } from './Blocks';
import { visited } from './pageRef';
import { blockAnchor, findModels, isRedirect, type Block, type PageDoc } from './pub';

type State = { s: 'loading' } | { s: 'ok'; doc: PageDoc } | { s: 'err'; msg: string; offline: boolean; missing: boolean };

/** Any page of the site made of words, pictures and forms: the server builds its blocks from the same data as the site page, and one renderer draws them. */
export function DocPage({ path, hash, n, find }: ScreenProps & { find?: { label: string; none: string } }) {
  const { c } = useTheme(); const { open } = useNav();
  const [st, setSt] = useState<State>({ s: 'loading' });
  const [typed, setTyped] = useState('');
  const list = useRef<FlatList<Block>>(null);
  const load = useCallback(async () => {
    let at = path;
    for (let hop = 0; hop < 4; hop++) {
      const r = await api.get<{ redirect: string } | PageDoc>('public', `/page?path=${encodeURIComponent(at)}`);
      if (!r.ok) return setSt({ s: 'err', msg: r.error, offline: r.code === 'offline', missing: r.code === 'not_found' });
      if (isRedirect(r.data)) { at = r.data.redirect; continue; }
      if (r.data.ref) void visited(r.data.ref.handle, r.data.ref.days);
      return setSt({ s: 'ok', doc: r.data });
    }
    setSt({ s: 'err', msg: 'That page moved too many times.', offline: false, missing: false });
  }, [path]);
  useEffect(() => { setSt({ s: 'loading' }); load(); }, [load]);
  const blocks: Block[] = st.s === 'ok' ? st.doc.blocks : [];
  const jump = (id: string) => { const k = blocks.findIndex((b) => blockAnchor(b) === id); if (k >= 0) list.current?.scrollToIndex({ index: k, animated: true }); return k >= 0; };
  const onAnchor = (id: string) => { if (!jump(id) && id) open(`/#${id}`); };
  const loaded = st.s === 'ok';
  // a link such as /#estimator opens the page at that part; a part this page does not have leaves it at the top
  useEffect(() => { if (loaded && hash) { const t = setTimeout(() => jump(hash), 120); return () => clearTimeout(t); } }, [loaded, hash, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = useGo(onAnchor);
  const act = (id: string) => (id === 'quote' ? go('/') : id === 'search' ? open('/search') : open('/contact'));
  if (st.s === 'loading') return <View style={{ flex: 1, padding: space.l, backgroundColor: c.bg }}><Skeleton lines={6} /></View>;
  if (st.s === 'err') return (
    <View style={{ flex: 1, padding: space.l, gap: space.m, backgroundColor: c.bg }}>
      {st.missing ? <Empty title="Page not found" body="That page is not here. Try the search, or see the devices we buy." /> : <Trouble text={st.msg} code={st.offline ? 'offline' : undefined} retry={() => { setSt({ s: 'loading' }); load(); }} />}
      {st.missing ? <><Button title="Search" onPress={() => open('/search')} /><Button kind="quiet" title="The devices we buy" onPress={() => open('/devices')} /></> : null}
    </View>
  );
  const shown = find ? findModels(st.doc.blocks, typed) : st.doc.blocks;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <PullActionsList<Block> listRef={list} data={shown} keyExtractor={(b, i) => `${i}${b.t}`} onRefresh={load}
        actions={[{ id: 'quote', label: 'Get a quote' }, { id: 'search', label: 'Search' }, { id: 'contact', label: 'Contact' }]} onAction={act}
        contentContainerStyle={{ padding: space.l, gap: space.m }} keyboardShouldPersistTaps="handled" onScrollToIndexFailed={() => {}}
        header={find ? <View style={{ paddingHorizontal: space.l, paddingTop: space.s }}><Field label={find.label} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} returnKeyType="search" /></View> : undefined}
        renderItem={({ item, index }) => <BlockView b={item} i={index} path={st.doc.path} go={go} />}
        ListEmptyComponent={<P quiet>{typed ? find?.none : 'Nothing here yet.'}</P>} />
    </View>
  );
}
