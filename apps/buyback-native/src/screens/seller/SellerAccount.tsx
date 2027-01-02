import { Alert, Text, View } from 'react-native';
import { api, clearSeller } from '../../session';
import { useMe } from '../../auth';
import { turnOffAlerts } from '../../push';
import { useNav } from '../../nav';
import { Button, Card, Group, H1, H2, Note, P, PullActionsList, Reveal, Skeleton, useTheme } from '../../ui';
import { space } from '../../theme';
import type { ScreenProps } from '../types';
import { Msg, useDo, useLoad } from './kit';
import { SignIn } from './SignIn';
import type { HomeVM } from './types';

/** /account and /account/sign-in: the sign-in for a signed-out person, the seller home for a signed-in one. */
export function SellerAccount({ query }: ScreenProps) {
  const { roles, ready } = useMe();
  if (!ready) return <View style={{ padding: space.l }}><Skeleton lines={4} /></View>;
  return roles.includes('seller') ? <Home /> : <SignIn next={query.next} />;
}

function Home() {
  const { c } = useTheme(); const { open } = useNav(); const me = useMe();
  const st = useLoad(() => api.get<HomeVM>('seller', '/seller/home'), []);
  const t = useDo(); const o = useDo(); const w = useDo();
  const signOut = async () => { await turnOffAlerts('seller').catch(() => {}); await o.run(() => api.post('seller', '/seller/sign-out', {})); await clearSeller(); await me.refresh(); };
  const h = st.data;
  const header = (
    <View style={{ padding: space.l, gap: space.m }}>
      {!h ? (st.err ? <><Note kind="bad">{st.err.error}</Note><Button kind="quiet" title="Try again" onPress={st.reload} /></> : <Skeleton lines={4} />) : (
        <>
          <Reveal><H1>{h.title}</H1></Reveal>
          {h.terms_due ? <Card><P>Our terms of use have changed. One tap accepts them.</P>
            <Button title="Accept new terms" busy={t.busy} onPress={async () => { if (await t.run(() => api.post('seller', '/seller/terms/accept', {}))) { await st.reload(); await me.refresh(); } }} />
            <Msg m={t.msg} /><Button kind="quiet" title="Read the full terms" onPress={() => open('/terms')} /></Card> : null}
          {h.unread_note ? <Card onPress={() => open('/account/updates')}><Text style={{ color: c.text, fontWeight: '600' }}>{h.unread_note}</Text></Card> : null}
          {h.waiting_note ? <Note kind="warn">{h.waiting_note}</Note> : null}
          {h.id_note ? <P>{h.id_note}</P> : null}
          {h.checks?.length ? <Card><H2>Please check</H2>{h.checks.map((x) => <Note key={x.text} kind={x.blocking ? 'bad' : 'warn'}>{x.text}</Note>)}<Button kind="quiet" title="Open payout details" onPress={() => open('/account/profile')} /></Card> : null}
          {h.start ? null : <H2>Your sales</H2>}
        </>
      )}
    </View>
  );
  return (
    <PullActionsList
      data={h?.sales ?? []} keyExtractor={(s) => s.id}
      actions={[{ id: 'sell', label: 'Sell a device' }, { id: 'profile', label: 'Payout details' }]}
      onAction={(id) => open(id === 'sell' ? '/#estimator' : '/account/profile')}
      onRefresh={st.reload} header={header}
      renderItem={({ item, index }) => (
        <View style={{ paddingHorizontal: space.l, paddingBottom: space.m }}>
          <Reveal i={index}>
            <Card onPress={() => open(`/account/sales/${item.id}`)}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text, fontWeight: '600' }}>{item.title}</Text><Text style={{ color: c.text, fontWeight: '600' }}>{item.amount}</Text></View>
              <Text style={{ color: c.text2, fontSize: 13 }}>{item.status}</Text><Text style={{ color: c.text2, fontSize: 13 }}>{item.meta}</Text>
            </Card>
          </Reveal>
        </View>
      )}
      ListEmptyComponent={h ? <View style={{ paddingHorizontal: space.l }}>{h.start ? <Card><H2>{h.start.heading}</H2><P quiet>{h.start.text}</P>
          {h.start.steps.map((s, i) => <View key={s.title} style={{ gap: 2 }}><Text style={{ color: c.text2, fontSize: 13 }}>{`Step ${i + 1}`}</Text><Text style={{ color: c.text, fontWeight: '600' }}>{s.title}</Text><P quiet>{s.text}</P></View>)}
          <Button title="Get a quote" onPress={() => open('/#estimator')} /><Button kind="quiet" title="Get your device ready" onPress={() => open('/guides')} /></Card> : <P quiet>No sales yet. A sale starts when we answer your request below with an offer.</P>}</View> : null}
      ListFooterComponent={h ? (
        <View style={{ padding: space.l, gap: space.m }}>
          {h.requests.length ? <Group title="Requests waiting for our offer" items={h.requests.map((r) => ({ title: r.text, icon: 'inbox' as const, onPress: () => open(`/my-request/${r.token}`) }))} /> : null}
          {h.codes?.length ? <><H2>Your bonus codes</H2>{h.codes.map((x) => <Card key={x}><P>{x}</P></Card>)}</> : null}
          {h.watches?.length ? <><H2>Your price alerts</H2>{h.watches.map((x) => <Card key={x.id}><Text style={{ color: c.text, fontWeight: '600' }}>{x.device}</Text><P quiet>{x.text}</P>
            <Button kind="quiet" title="Get my price now" onPress={() => open(x.to)} /><Button kind="quiet" title="Stop this alert" busy={w.busy} onPress={async () => { if (await w.run(() => api.post('seller', `/seller/watches/${x.id}/stop`, {}))) await st.reload(); }} /></Card>)}<Msg m={w.msg} /></> : null}
          <Group title="Your account" items={[{ title: 'Payout details and password', icon: 'user', onPress: () => open('/account/profile') }, { title: 'Updates', icon: 'bell', onPress: () => open('/account/updates') }, { title: 'Emails and texts', icon: 'send', onPress: () => open('/account/emails') }, { title: 'Rewards', icon: 'star', onPress: () => open('/account/rewards') }, { title: 'Sell another device', icon: 'tag', onPress: () => open('/#estimator') }]} />
          <P quiet>{h.paid_line}</P>
          <Button kind="quiet" title="Sign out" busy={o.busy} onPress={() => { Alert.alert('Sign out?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', onPress: signOut }]); }} />
        </View>
      ) : null}
    />
  );
}
