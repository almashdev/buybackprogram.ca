import { Share, Text, View } from 'react-native';
import { useNav } from '../../nav';
import { api } from '../../session';
import { Button, H1, Note, P, Reveal, Screen, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { ScreenProps } from '../types';
import { Async, Section, useLoad } from './kit';
import type { PartnerVM } from './types';

/** /partner/[token]: a referral partner's own page: link, requests, what is owed and paid, and earnings. */
export function SellerPartner({ params }: ScreenProps) {
  const { c } = useTheme(); const { openPdf } = useNav(); const token = params.token ?? '';
  const st = useLoad(() => api.get<PartnerVM>('public', `/seller/partner/${encodeURIComponent(token)}`), [token]);
  return (
    <Screen>
      <Async st={st}>{(p) => (
        <>
          <Reveal><H1>{p.title}</H1></Reveal>
          {p.paused ? <Note kind="warn">{p.paused}</Note> : null}
          <Section i={1} title="Your link">
            <Text selectable style={{ color: c.text, fontFamily: 'Courier' }}>{p.link}</Text>
            <P quiet>{p.link_text}</P>
            <Button kind="quiet" title="Share my link" onPress={() => { Share.share({ message: p.link }).catch(() => {}); }} />
          </Section>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {p.stats.map(([k, v]) => <View key={k} style={{ flexGrow: 1, flexBasis: '45%', borderWidth: 1, borderColor: c.line, borderRadius: 16, backgroundColor: c.card, padding: space.m, alignItems: 'center' }}><Text style={{ color: c.text2, fontSize: type.small }}>{k}</Text><Text style={{ color: c.text, fontSize: type.h1, fontWeight: '700' }}>{v}</Text></View>)}
          </View>
          {p.statements?.length ? <Section i={2} title="Your statements">
            {p.statements.map((s) => <View key={s.title} style={{ gap: space.s, paddingBottom: space.m }}>
              <Text style={{ color: c.text, fontWeight: '700' }}>{s.title}</Text><P quiet>{s.text}</P>
              {s.rows.map((r, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text }}>{r.left}</Text><Text style={{ color: c.text }}>{r.right}</Text></View>)}
              <Button kind="quiet" title={`Open the ${s.title} statement (PDF)`} onPress={() => openPdf(s.pdf, `Statement, ${s.title}`)} /></View>)}
          </Section> : null}
          <Section i={3} title="Earnings">
            {p.earnings.length ? p.earnings.map((e, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ flex: 1, color: c.text }}>{e.left}</Text><Text style={{ color: c.text }}>{e.right}</Text></View>) : <P quiet>{p.empty}</P>}
          </Section>
        </>
      )}</Async>
    </Screen>
  );
}
