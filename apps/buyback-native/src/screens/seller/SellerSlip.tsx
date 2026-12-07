import { Share, Text, View } from 'react-native';
import { api } from '../../session';
import { Button, H1, P, Reveal, Screen, useTheme } from '../../ui';
import type { ScreenProps } from '../types';
import { Bars } from './Draw';
import { Async, useLoad } from './kit';
import type { SlipVM } from './types';

/** /sale/[token]/slip: the sale code as bars and big letters, to show at drop-off or share and print. */
export function SellerSlip({ params }: ScreenProps) {
  const { c } = useTheme(); const token = params.token ?? '';
  const st = useLoad(() => api.get<SlipVM>('public', `/seller/by-link/${encodeURIComponent(token)}/slip`), [token]);
  return (
    <Screen>
      <Async st={st}>{(s) => (
        <>
          <Reveal><H1>{s.heading}</H1></Reveal>
          <P quiet>{s.lead}</P>
          <Bars code={s.code} width={s.width} bars={s.bars} />
          <Text accessibilityLabel={`Sale code ${s.code}`} style={{ color: c.text, fontSize: 34, fontWeight: '700', letterSpacing: 4, fontFamily: 'Courier' }}>{s.code}</Text>
          {s.rows.map(([k, v]) => <View key={k} style={{ gap: 2 }}><Text style={{ color: c.text2, fontSize: 13 }}>{k}</Text><P>{v}</P></View>)}
          <P quiet>{s.checklist}</P>
          <Button kind="quiet" title="Share the sale code" onPress={() => { Share.share({ message: `Sale code ${s.code}` }).catch(() => {}); }} />
        </>
      )}</Async>
    </Screen>
  );
}

