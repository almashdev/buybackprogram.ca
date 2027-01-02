import { Text, View } from 'react-native';
import { api } from '../../session';
import { useMe } from '../../auth';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { sellerPhotos, useArrived } from '../../uploads';
import { useNav } from '../../nav';
import { Button, H1, Note, P, Reveal, Screen, useTheme } from '../../ui';
import type { ScreenProps } from '../types';
import { Async, Msg, Section, useDo, useLoad } from './kit';
import { AcceptCard, AgainCard, CancelCard, FinalCard, Messages, NowCard, ReadyCard, Steps, TestCards, TipCard } from './SaleParts';
import { SignIn } from './SignIn';
import type { SaleVM } from './types';

/** One sale, by the account (/account/sales/[id]) or by the private link of an email (/sale/[token]): the same page, the same steps. */
export function SellerSale({ path, params }: ScreenProps) {
  const { roles } = useMe();
  if (params.id) return roles.includes('seller') ? <SaleBody by={{ id: params.id }} /> : <SignIn next={path} />;
  return <SaleBody by={{ token: params.token ?? '' }} />;
}

export function SaleBody({ by }: { by: { id: string } | { token: string } }) {
  const { c } = useTheme(); const { open, openPdf } = useNav();
  const acct = 'id' in by, aud = acct ? 'seller' : 'public';
  const base = acct ? `/seller/sales/${by.id}` : `/seller/by-link/${(by as { token: string }).token}`;
  const st = useLoad(() => api.get<SaleVM>(aud, base), [base]);
  const files = useLoad(() => api.get<{ bill: string | null; statement: string | null; certificate: string | null; bulk: boolean; replaced?: Record<string, string> }>(aud, `${base}/files`), [base, st.data?.status, st.data?.signed_line]);
  const a = useDo(); useArrived(st.data?.id ?? 'none', st.reload);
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
          <NowCard n={s.now} />
          {s.ready ? <ReadyCard r={s.ready} act={act} photos={sellerPhotos(s, 'device_photo', acct)} token={s.token} canUpload={s.can_upload} /> : null}
          {s.accept ? <AcceptCard a={s.accept} act={act} busy={a.busy} sellerEmail={s.accept.email ?? null} /> : null}
          {s.again ? <AgainCard a={s.again} act={act} busy={a.busy} /> : null}
          {s.final ? <FinalCard f={s.final} act={act} busy={a.busy} token={s.token} /> : null}
          {s.price_signed ? <Note kind="ok">{s.price_signed}</Note> : null}
          {s.tests.length ? <TestCards tests={s.tests} act={act} busy={a.busy} token={s.token} /> : null}
          {s.id_card ? (
            <Section title={s.id_card.heading} i={4}>
              {s.id_card.reason ? <Note kind="bad">{s.id_card.reason}</Note> : null}
              <P quiet>{s.id_card.text}</P>
              <MultiPhoto {...sellerPhotos(s, s.id_card.side ?? 'id_front', acct)} label={`The ${s.id_card.side === 'id_back' ? 'back' : 'front'} of your ID`} hint="It is never kept on this phone." chooseLabel="Choose a photo" />
            </Section>
          ) : null}
          {s.id_wait ? <P>{s.id_wait}</P> : null}
          {s.tip ? <TipCard tip={s.tip} act={act} busy={a.busy} /> : null}
          {files.data && (files.data.bill || files.data.statement || files.data.certificate || s.replaced?.length) ? (
            <Section title="Your documents">
              {files.data.certificate ? <Button kind="quiet" title="Open the data-wipe certificate (PDF)" onPress={() => openPdf(files.data!.certificate!, 'Data-wipe certificate')} /> : null}
              {s.signed_line ? <P quiet>{s.signed_line}</P> : null}
              {files.data.bill ? <Button kind="quiet" title={files.data.bulk ? 'Open the signed bulk sale agreement (PDF)' : 'Open the signed bill of sale (PDF)'} onPress={() => openPdf(files.data!.bill!, 'Bill of sale')} /> : null}
              {(s.replaced ?? []).map((r) => files.data!.replaced?.[r.id] ? <View key={r.id}><P quiet>{r.text}</P><Button kind="quiet" title="Open the earlier copy (PDF)" onPress={() => openPdf(files.data!.replaced![r.id]!, 'Earlier copy, replaced')} /></View> : null)}
              {files.data.statement ? <Button kind="quiet" title="Open the statement (PDF)" onPress={() => openPdf(files.data!.statement!, 'Statement')} /> : null}
            </Section>
          ) : null}
          {s.messages ? <Messages m={s.messages} act={act} busy={a.busy} /> : null}
          {s.can_cancel ? <CancelCard act={act} busy={a.busy} /> : null}
          <Msg m={a.msg} />
        </>
      )}</Async>
    </Screen>
  );
}
