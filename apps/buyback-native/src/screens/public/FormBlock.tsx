import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../session';
import { useNav } from '../../nav';
import { Button, Field, H2, Note, P, Pressy, success, useTheme } from '../../ui';
import { HIT, radius, space, type } from '../../theme';
import { formProblems, type FormField } from './pub';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

type Form = { id: string; title?: string; fields: FormField[]; submit: string; done: string };
const KEYBOARD: Partial<Record<NonNullable<FormField['kind']>, 'email-address' | 'phone-pad' | 'numeric'>> = { email: 'email-address', phone: 'phone-pad', number: 'numeric' };

/** A form of a doc: the site's LeadForm field for field. It lists what is missing beside the send button, keeps what was typed and shows the server's refusal in plain words. */
export function FormBlock({ form, path, extra, omit = [], intro, initial = {} }: { form: Form; path: string; extra?: Record<string, unknown>; omit?: string[]; intro?: string; initial?: Record<string, string> }) {
  const { c } = useTheme(); const { open } = useNav();
  const fields = form.fields.filter((f) => !omit.includes(f.name));
  const [v, setV] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(fields.filter((f) => f.kind === 'pick').map((f) => [f.name, f.options?.[0]?.value ?? ''])), ...initial }));
  const [problems, setProblems] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [done, setDone] = useState<{ token: string } | null>(null);
  const kind = form.id.split(':')[0];
  async function send() {
    const missing = formProblems(fields, v);
    if (missing.length) return setProblems(missing);
    setBusy(true); setProblems([]);
    const r = await api.post<{ token: string }>('public', '/lead', { form: form.id, values: v, path, ...extra });
    setBusy(false);
    if (r.ok) { success(); setDone({ token: r.data.token }); } else setProblems([r.error]);
  }
  if (done) {
    const [a, ...rest] = form.done.split('\n');
    return (
      <View accessibilityLiveRegion="polite" style={{ backgroundColor: '#0F1B2D', borderRadius: radius.outer, padding: space.xl, gap: space.s, alignItems: 'center' }}>
        <Text style={{ color: '#F59E0B', fontSize: type.h1, fontWeight: '700', textAlign: 'center' }}>{a}</Text>
        {rest.map((t) => <Text key={t} style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center' }}>{t}</Text>)}
        {done.token && kind !== 'contact' && kind !== 'buy' ? <Button kind="accent" title="See your request" onPress={() => open(`/my-request/${done.token}`)} /> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: space.m }}>
      {form.title ? <H2>{form.title}</H2> : null}
      {intro ? <P quiet>{intro}</P> : null}
      {fields.map((f) => f.kind === 'pick' ? (
        <View key={f.name} style={{ gap: space.xs }}>
          <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{f.label}</Text>
          <View style={{ gap: space.s }}>{(f.options ?? []).map((o) => {
            const on = (v[f.name] ?? '') === o.value;
            return <Pressy key={o.value || 'none'} role="button" label={o.label} onPress={() => setV({ ...v, [f.name]: o.value })}>
              <View style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? 'rgba(245,158,11,0.1)' : c.card }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: on ? '600' : '400' }}>{o.label}</Text></View></Pressy>;
          })}</View>
        </View>
      ) : (
        <View key={f.name} style={{ gap: 4 }}>
          <Field label={f.label} value={v[f.name] ?? ''} placeholder={f.hint} onChangeText={(t) => setV({ ...v, [f.name]: t })} keyboardType={f.kind ? KEYBOARD[f.kind] : undefined}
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
