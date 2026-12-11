import { Text, View } from 'react-native';
import { api } from '../../session';
import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { Button, H1, Note, P, Pressy, Reveal, Screen, useTheme } from '../../ui';
import { space } from '../../theme';
import type { ScreenProps } from '../types';
import { PhotoButton } from './Capture';
import { Async, Msg, Section, useDo, useLoad } from './kit';
import { AcceptCard, FinalCard, Messages, NextCard, Steps, TestCards } from './SaleParts';
import { SignIn } from './SignIn';
import type { SaleVM } from './types';

/** One sale, by the account (/account/sales/[id]) or by the private link of an email (/sale/[token]): the same page, the same steps. */
export function SellerSale({ path, params }: ScreenProps) {
  const { roles } = useMe();
  if (params.id) return roles.includes('seller') ? <SaleBody by={{ id: params.id }} /> : <SignIn next={path} />;
  return <SaleBody by={{ token: params.token ?? '' }} />;
}

export function SaleBody({ by }: { by: { id: string } | { token: string } }) {
  const { c } = useTheme(); const { open, openPdf } = useNav(); const { sellerName } = useMe();
  const acct = 'id' in by, aud = acct ? 'seller' : 'public';
  const base = acct ? `/seller/sales/${by.id}` : `/seller/by-link/${(by as { token: string }).token}`;
  const st = useLoad(() => api.get<SaleVM>(aud, base), [base]);
  const files = useLoad(() => api.get<{ bill: string | null; statement: string | null; bulk: boolean }>(aud, `${base}/files`), [base, st.data?.status]);
  const a = useDo();
  const act = async (body: Record<string, unknown>) => {
    const r = await a.run(() => api.post<{ message: string; sale: SaleVM }>(aud, `${base}/act`, body), (d) => d.message);
    if (r) st.set(r.sale);
    return r;
  };
  return (
    <Screen>
      <Async st={st}>{(s) => (
        <>
          <Reveal><H1>{s.heading}</H1></Reveal>
          {s.steps ? <Steps steps={s.steps} /> : null}
          <P quiet>{s.intro}</P>
          {s.banners.map((b) => (
            <Section key={b.title} title={b.title} i={1}><P quiet>{b.text}</P>{b.cta ? <Button title={b.cta.label} onPress={() => open(b.cta!.to)} /> : null}</Section>
          ))}
          {s.accept ? <AcceptCard a={s.accept} act={act} busy={a.busy} sellerEmail={s.accept.email ?? null} /> : null}
          {s.final ? <FinalCard f={s.final} act={act} busy={a.busy} token={s.token} /> : null}
          {s.next ? <NextCard n={s.next} act={act} busy={a.busy} /> : null}
          {s.price_signed ? <Note kind="ok">{s.price_signed}</Note> : null}
          {s.tests.length ? <TestCards tests={s.tests} act={act} busy={a.busy} token={s.token} /> : null}
          {s.id_card ? (
            <Section title={s.id_card.heading} i={4}>
              {s.id_card.reason ? <Note kind="bad">{s.id_card.reason}</Note> : null}
              <P quiet>{s.id_card.text}</P>
              <PhotoButton title="Take a photo of your ID" kind="id_front" token={s.token} onSaved={st.reload} />
            </Section>
          ) : null}
          {s.id_wait ? <P>{s.id_wait}</P> : null}
          {s.prep ? (
            <Section title={s.prep.heading} i={5}>
              {s.prep.items.map((t, i) => <Text key={t} style={{ color: c.text, fontSize: 15, lineHeight: 22 }}>{`${i + 1}. ${t}`}</Text>)}
              <P quiet>{s.prep.note}</P>
              {s.can_upload ? <View style={{ gap: space.s }}><P quiet>{s.prep.photo_text}</P><PhotoButton title="Add photos of the device" kind="device_photo" token={s.token} many onSaved={st.reload} />{s.prep.photos_saved ? <P quiet>{`${s.prep.photos_saved} photos saved.`}</P> : null}</View> : null}
            </Section>
          ) : null}
          {files.data && (files.data.bill || files.data.statement) ? (
            <Section title="Your documents">
              {files.data.bill ? <Button kind="quiet" title={files.data.bulk ? 'Open the signed bulk sale agreement (PDF)' : 'Open the signed bill of sale (PDF)'} onPress={() => openPdf(files.data!.bill!, 'Bill of sale')} /> : null}
              {files.data.statement ? <Button kind="quiet" title="Open the statement (PDF)" onPress={() => openPdf(files.data!.statement!, 'Statement')} /> : null}
            </Section>
          ) : null}
          {s.returning ? <Section title={s.returning.heading}><P quiet>{s.returning.text}</P></Section> : null}
          {s.messages ? <Messages m={s.messages} act={act} busy={a.busy} /> : null}
          <Msg m={a.msg} />
          {acct ? <Pressy role="link" onPress={() => open('/account')} label="Your account"><Text style={{ color: c.text2, textDecorationLine: 'underline' }}>{sellerName ? `${sellerName}, back to your account` : 'Your account'}</Text></Pressy> : null}
        </>
      )}</Async>
    </Screen>
  );
}
