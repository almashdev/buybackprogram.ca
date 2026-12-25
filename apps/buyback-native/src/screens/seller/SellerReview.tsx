import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { api } from '../../session';
import { Button, Field, H1, P, Pressy, Reveal, Screen, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { ScreenProps } from '../types';
import { Async, Msg, Section, useDo, useLoad } from './kit';
import type { ReviewVM } from './types';

/** /sale/[token]/review: stars and a few words, one review per sale. */
export function SellerReview({ params }: ScreenProps) {
  const { c } = useTheme(); const token = params.token ?? '';
  const st = useLoad(() => api.get<ReviewVM>('public', `/seller/by-link/${encodeURIComponent(token)}/review`), [token]);
  const [stars, setStars] = useState(0); const [body, setBody] = useState(''); const d = useDo(); const [sent, setSent] = useState<{ google: string | null } | null>(null);
  return (
    <Screen>
      <Async st={st}>{(r) => sent ? (
        <Section i={1} title="Thank you."><P>{r.done}</P>{sent.google ? <Button title="Also post it on Google" onPress={() => { Linking.openURL(sent.google!).catch(() => {}); }} /> : null}</Section>
      ) : (
        <>
          <Reveal><H1>{r.title}</H1></Reveal>
          <P quiet>{r.lead}</P>
          <Text style={{ color: c.text, fontWeight: '600' }}>Your rating</Text>
          <View style={{ flexDirection: 'row', gap: space.xs }} accessibilityRole="radiogroup">
            {[1, 2, 3, 4, 5].map((n) => <Pressy key={n} onPress={() => setStars(n)} label={`${n} star${n > 1 ? 's' : ''}`}><Text style={{ fontSize: type.display, color: n <= stars ? c.accent : c.line, minWidth: 44, textAlign: 'center' }}>{'★'}</Text></Pressy>)}
          </View>
          <Field label="How did it go?" value={body} onChangeText={setBody} multiline maxLength={2000} placeholder={r.placeholder} style={{ minHeight: 110, textAlignVertical: 'top' }} />
          <Button title="Send my review" busy={d.busy} onPress={async () => { const a = await d.run(() => api.post<{ google_url: string | null }>('public', `/seller/by-link/${encodeURIComponent(token)}/review`, { rating: stars, body })); if (a) setSent({ google: a.google_url }); }} />
          <Msg m={d.msg} />
        </>
      )}</Async>
    </Screen>
  );
}

