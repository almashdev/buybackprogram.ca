import { Text, View } from 'react-native';
import { api } from '../../session';
import { useNav } from '../../nav';
import { Empty, H1, P, PullActionsList, Pressy, Reveal, useTheme } from '../../ui';
import { space } from '../../theme';
import type { ScreenProps } from '../types';
import { Gate } from './Gate';
import { Async, useLoad } from './kit';
import type { UpdatesVM } from './types';

/** /account/updates: everything we sent the seller, newest first. Opening it marks the updates read, as on the site. */
export function SellerUpdates({ path }: ScreenProps) { return <Gate path={path}><UpdatesBody /></Gate>; }
function UpdatesBody() {
  const { c } = useTheme(); const { open } = useNav();
  const st = useLoad(() => api.get<UpdatesVM>('seller', '/seller/updates'), []);
  const u = st.data;
  return (
    <PullActionsList
      data={u?.rows ?? []} keyExtractor={(r) => r.id} onRefresh={st.reload} onAction={(id) => open(id === 'account' ? '/account' : '/account/profile')}
      actions={[{ id: 'account', label: 'Your account' }, { id: 'profile', label: 'Payout details' }]}
      header={<View style={{ padding: space.l, gap: space.m }}><Reveal><H1>Your updates</H1></Reveal>{u ? <P quiet>{u.intro}</P> : <Async st={st}>{() => null}</Async>}</View>}
      renderItem={({ item, index }) => (
        <View style={{ paddingHorizontal: space.l, paddingBottom: space.m }}><Reveal i={index}>
          <View style={{ borderWidth: 1, borderColor: item.urgent ? c.accent : c.line, borderRadius: 16, backgroundColor: c.card, padding: space.l, gap: space.xs }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text, fontWeight: '600' }}>{item.fresh ? 'New: ' : ''}{item.title}</Text><Text style={{ color: c.text2, fontSize: 13 }}>{item.when}</Text></View>
            <Text style={{ color: c.text }}>{item.body}</Text>
            {item.link ? <Pressy role="link" onPress={() => open(item.link!.to)} label={item.link.label}><Text style={{ color: c.text, textDecorationLine: 'underline', fontWeight: '600' }}>{item.link.label}</Text></Pressy> : null}
          </View>
        </Reveal></View>
      )}
      ListEmptyComponent={u ? <View style={{ paddingHorizontal: space.l }}><Empty title="No updates yet" body={u.empty} /></View> : null}
    />
  );
}

