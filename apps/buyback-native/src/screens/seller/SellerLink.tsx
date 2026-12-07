import { useState } from 'react';
import { api, saveSeller } from '../../session';
import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { Button, Field, H1, P, Reveal, Screen } from '../../ui';
import type { ScreenProps } from '../types';
import { Async, Msg, Section, useDo, useLoad } from './kit';
import type { LinkVM } from './types';

/** /account/link/[token]: the emailed link. Nothing is used up until the button is pressed, so a mail scanner does not spend it. */
export function SellerLink({ params, query }: ScreenProps) {
  const { refresh } = useMe(); const { back, open } = useNav();
  const token = params.token ?? ''; const p = query.p ?? 'in';
  const st = useLoad(() => api.get<LinkVM>('public', `/seller/link/${encodeURIComponent(token)}?p=${encodeURIComponent(p)}`), [token, p]);
  const [pw, setPw] = useState(''); const d = useDo();
  return (
    <Screen>
      <Async st={st}>{(l) => (
        <>
          <Reveal><H1>{l.title}</H1></Reveal>
          {!l.valid ? <Section i={1}><P quiet>{l.bad}</P><Button title="Get a new link" onPress={() => open('/account/sign-in')} /></Section> : (
            <Section i={1}>
              {l.purpose !== 'sign_in' ? <Field label="Choose a password (10 characters or more)" value={pw} onChangeText={setPw} secureTextEntry autoComplete="new-password" textContentType="newPassword" /> : <P quiet>{l.text}</P>}
              <Button title={l.button} busy={d.busy} disabled={l.purpose !== 'sign_in' && pw.length < 10}
                onPress={async () => { const r = await d.run(() => api.post<{ token: string }>('public', '/seller/link/verify', { token, purpose: l.purpose, password: pw })); if (r) { await saveSeller(r.token); await refresh(); back(); } }} />
              <Msg m={d.msg} />
            </Section>
          )}
        </>
      )}</Async>
    </Screen>
  );
}

