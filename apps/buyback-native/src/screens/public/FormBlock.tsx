import { Done } from '@almash/kit/native-app/Done';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '../../session';
import { useNav } from '../../nav';
import { Button, Field, H2, Note, P, Pick, Sheet, success } from '../../ui';
import { space } from '../../theme';
import { pageRef } from './pageRef';
import { doneLines, formProblems, type FormField } from './pub';
import { useUnsentForm } from '@almash/kit/leads/app';
import { unsent } from './unsent';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

type Form = { id: string; title?: string; fields: FormField[]; submit: string; done: string };
const KEYBOARD: Partial<Record<NonNullable<FormField['kind']>, 'email-address' | 'phone-pad' | 'numeric'>> = { email: 'email-address', phone: 'phone-pad', number: 'numeric' };

/** A form of a doc: the site's LeadForm field for field. It lists what is missing beside the send button, keeps what was typed and shows the server's refusal in plain words. */
export function FormBlock({ form, path, extra, omit = [], intro, initial = {}, onSent }: { form: Form; path: string; extra?: Record<string, unknown>; omit?: string[]; intro?: string; initial?: Record<string, string>; onSent?: () => void }) {
  const { open } = useNav();
  const fields = form.fields.filter((f) => !omit.includes(f.name));
  const [v, setV] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(fields.filter((f) => f.kind === 'pick').map((f) => [f.name, f.options?.[0]?.value ?? ''])), ...initial }));
  const [problems, setProblems] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [done, setDone] = useState<{ token: string } | null>(null);
  const [seen, setSeen] = useState(true); const kind = form.id.split(':')[0]!;
  const keep = useUnsentForm(unsent, kind, path, v);
  async function send() {
    const missing = formProblems(fields, v);
    if (missing.length) return setProblems(missing);
    setBusy(true); setProblems([]);
    const r = await api.post<{ token: string }>('public', '/lead', { form: form.id, values: v, path, via: await pageRef(), ...extra });
    setBusy(false);
    if (r.ok) { keep.sent(); success(); setDone({ token: r.data.token }); setSeen(false); onSent?.(); } else setProblems([r.error]);
  }
  if (done) {
    const [a, ...rest] = doneLines(form.done, !!v.email?.trim());
    const view = done.token && kind !== 'contact' && kind !== 'buy' ? <Button title="See your request" onPress={() => { setSeen(true); open(`/my-request/${done.token}`); }} /> : null;
    // the answer opens over the page, so it is seen wherever the form stood
    return (
      <View style={{ gap: space.m }}>
        <Done tap={false}>{a ?? 'Sent'}</Done>{view}
        <Sheet open={!seen} onClose={() => setSeen(true)} title={a ?? 'Sent'}>{rest.map((t) => <P key={t}>{t}</P>)}{view ?? <Button title="Close" onPress={() => setSeen(true)} />}</Sheet>
      </View>
    );
  }
  return (
    <View style={{ gap: space.m }}>
      {form.title ? <H2>{form.title}</H2> : null}
      {intro ? <P quiet>{intro}</P> : null}
      {fields.map((f) => f.kind === 'pick' ? (
        <Pick key={f.name} label={f.label} value={v[f.name] ?? ''} options={f.options ?? []} onChange={(x) => setV({ ...v, [f.name]: x })} />
      ) : (
        <View key={f.name} style={{ gap: 4 }}>
          <Field label={f.label} value={v[f.name] ?? ''} placeholder={f.hint} onChangeText={(t) => setV({ ...v, [f.name]: t })} onBlur={f.name === 'name' || f.kind === 'email' || f.kind === 'phone' ? keep.left : undefined} keyboardType={f.kind ? KEYBOARD[f.kind] : undefined}
            autoCapitalize={f.kind === 'email' ? 'none' : undefined} autoCorrect={f.kind === 'email' ? false : undefined} multiline={f.kind === 'long'} maxLength={f.kind === 'long' ? 4000 : 160} />
          {f.kind === 'email' && isAppleRelay(v[f.name] ?? '') ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
        </View>
      ))}
      {problems.length ? <View accessibilityLiveRegion="polite" style={{ gap: 2 }}>{problems.map((p) => <Note key={p} kind="bad">{p}</Note>)}</View> : <P quiet>We reply by email or phone. See our privacy policy.</P>}
      <Button title={busy ? 'Sending' : form.submit} busy={busy} onPress={send} />
      {problems.length ? null : <Button kind="quiet" title="Privacy policy" onPress={() => open('/privacy')} />}
    </View>
  );
}
