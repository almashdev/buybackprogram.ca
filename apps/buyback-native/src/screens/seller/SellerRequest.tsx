import { api } from '../../session';
import { useNav } from '../../nav';
import { Button, Details, H1, H2, P, Reveal, Screen } from '../../ui';
import type { ScreenProps } from '../types';
import { Async, Msg, PriceLines, Section, useDo, useLoad } from './kit';
import { NowCard } from './SaleParts';
import { SaleBody } from './SellerSale';
import type { RequestVM, SavedQuoteVM } from './types';

/** /my-request/[token]: the page from the confirmation email. When the offer exists it shows the sale. */
export function SellerRequest({ params }: ScreenProps) {
  const { open } = useNav(); const token = params.token ?? '';
  const st = useLoad(() => api.get<{ request?: RequestVM; talk?: { heading: string; text: string; button: string } | null; quote?: SavedQuoteVM }>('public', `/seller/request/${encodeURIComponent(token)}`), [token]);
  const d = useDo();
  const r = st.data?.request;
  if (r?.sale_token) return <SaleBody by={{ token: r.sale_token }} />;
  return (
    <Screen>
      <Async st={st}>{(x) => x.quote ? (
        <>
          <Reveal><H1>{x.quote.title}</H1></Reveal>
          <Section i={1}><H2>{x.quote.headline}</H2><P quiet>{x.quote.text}</P><Button title={x.quote.cta.label} onPress={() => open(x.quote!.cta.to)} /></Section>
        </>
      ) : (
        <>
          <Reveal><H1>{x.request!.title}</H1></Reveal>
          <NowCard n={x.request!.now} />
          <Section i={2}><Details rows={x.request!.rows} /></Section>
          {x.request!.list ? <Section i={3} title={x.request!.list.heading}><PriceLines rows={x.request!.list.rows} />{x.request!.list.total ? <PriceLines rows={[{ name: 'Total', detail: '', amount: x.request!.list.total }]} /> : null}{x.request!.list.note ? <P quiet>{x.request!.list.note}</P> : null}</Section> : null}
          {x.request!.accept ? (
            <Section i={2} title={x.request!.accept.heading}>
              <P quiet>{x.request!.accept.text}</P>
              <Button title={x.request!.accept.button} busy={d.busy} onPress={async () => { const a = await d.run(() => api.post<{ sale_token: string }>('public', `/seller/request/${encodeURIComponent(token)}/accept`, {})); if (a) open(`/sale/${a.sale_token}`); }} />
              <Msg m={d.msg} />
            </Section>
          ) : null}
          {x.talk ? <Section i={3} title={x.talk.heading}><P quiet>{x.talk.text}</P><Button kind="quiet" title={x.talk.button} onPress={() => open(`/call/${token}`)} /></Section> : null}
          <P quiet>{x.request!.help}</P>
          {x.request!.email ? <Button kind="quiet" title="Write to us" onPress={() => open(`mailto:${x.request!.email}`)} /> : null}
        </>
      )}</Async>
    </Screen>
  );
}

