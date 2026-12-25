import { useState } from 'react';
import { Text } from 'react-native';
import { api } from '../../session';
import { Button, Field, H1, P, Reveal, Screen, Card, useTheme } from '../../ui';
import type { ScreenProps } from '../types';
import { Gate } from './Gate';
import { Async, Msg, Pick, Section, useDo, useLoad } from './kit';
import { type } from '../../theme';
import type { RewardsVM } from './types';

/** /account/rewards: tier, tiers, bonus codes and the one-time birthday. */
export function SellerRewards({ path }: ScreenProps) { return <Gate path={path}><RewardsBody /></Gate>; }
function RewardsBody() {
  const { c } = useTheme();
  const st = useLoad(() => api.get<RewardsVM>('seller', '/seller/rewards'), []);
  return (
    <Screen>
      <Reveal><H1>Your rewards</H1></Reveal>
      <Async st={st}>{(r) => (<>
        <P quiet>{r.lead}</P>
        <Section i={1}>
          <Text style={{ color: c.text2, fontSize: 13 }}>Your tier</Text>
          <Text style={{ color: c.text, fontSize: type.display, fontWeight: '700' }}>{r.tier}</Text>
          <P quiet>{r.summary}</P>{r.next ? <P quiet>{r.next}</P> : null}
        </Section>
        <Section title="Tiers" i={2}>{r.tiers.map((t) => <P key={t.label}><Text style={{ fontWeight: '700' }}>{t.label}</Text>{`, ${t.text}`}</P>)}</Section>
        <Section title="Your bonus codes" i={3}>{r.codes.length ? r.codes.map((x) => <Card key={x}><P>{x}</P></Card>) : <P quiet>{r.no_codes}</P>}</Section>
        {r.birthday ? <P quiet>{r.birthday}</P> : <Birthday months={r.months} done={st.reload} />}
      </>)}</Async>
    </Screen>
  );
}
function Birthday({ months, done }: { months: Array<{ value: string; label: string }>; done: () => Promise<unknown> }) {
  const [month, setMonth] = useState('01'); const [day, setDay] = useState(''); const d = useDo();
  return (
    <Section title="Your birthday" i={4}>
      <P quiet>Optional. Only the month and day, saved once, used for the birthday bonus.</P>
      <Pick label="Month" value={month} options={months} onChange={setMonth} />
      <Field label="Day" value={day} onChangeText={(v) => setDay(v.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" maxLength={2} />
      <Button kind="quiet" title="Save my birthday" busy={d.busy} disabled={!day} onPress={async () => { if (await d.run(() => api.post<{ message: string }>('seller', '/seller/birthday', { month, day }), (x) => x.message)) await done(); }} />
      <Msg m={d.msg} />
    </Section>
  );
}
