import { useCallback, useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import type { Answer } from '../api';
import { Card, H2, Note, P, Skeleton, Trouble, useTheme } from '../ui';
import { space } from '../theme';

// The emails and texts a person gets (0181): the site's page, with a switch for each. One part for the seller's account, the
// staff account and the investor portal. Every switch saves at once; a refusal puts it back and says why.
export interface ChoiceVM { code: string; label: string; help: string; stop: string | null; switches: Array<{ channel: 'email' | 'text'; word: string; on: boolean }> }
export interface ChoicesVM { to: string; choose: ChoiceVM[]; always_title: string; always_words: string; always: Array<{ label: string; help: string }> }
type Change = Record<string, { email?: boolean; text?: boolean }>;

export function EmailChoices({ load, save }: { load: () => Promise<Answer<ChoicesVM>>; save: (choices: Change) => Promise<Answer<ChoicesVM>> }) {
  const { c } = useTheme();
  const [d, setD] = useState<ChoicesVM | null>(null); const [err, setErr] = useState<{ error: string; code: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState('');
  const read = useCallback(async () => { const r = await load(); if (r.ok) { setD(r.data); setErr(null); } else setErr({ error: r.error, code: r.code }); }, [load]);
  useEffect(() => { void read(); }, [read]);
  if (!d) return err ? <Trouble text={err.error} code={err.code} retry={() => { void read(); }} /> : <Card><Skeleton lines={4} /></Card>;
  const set = async (r: ChoiceVM, channel: 'email' | 'text', on: boolean) => {
    const was = d;
    setBusy(r.code); setMsg(null);
    setD({ ...d, choose: d.choose.map((x) => (x.code === r.code ? { ...x, switches: x.switches.map((s) => (s.channel === channel ? { ...s, on } : s)) } : x)) });
    const a = await save({ [r.code]: { [channel]: on } });
    setBusy('');
    if (a.ok) { setD(a.data); setMsg({ ok: true, text: `Saved: ${r.label}, ${channel} ${on ? 'on' : 'off'}.` }); } else { setD(was); setMsg({ ok: false, text: a.error }); }
  };
  return (
    <>
      <Card>
        <H2>{d.choose.some((r) => r.switches.some((s) => s.channel === 'text')) ? 'Emails and texts you choose' : 'Emails you choose'}</H2><P quiet>{`For ${d.to}.`}</P>
        {d.choose.map((r) => (
          <View key={r.code} style={{ gap: space.xs, paddingVertical: space.s, borderTopWidth: 1, borderTopColor: c.line }}>
            <Text style={{ color: c.text, fontWeight: '700' }}>{r.label}</Text><P quiet>{r.help}</P>
            {r.stop ? <P quiet>{`Off. ${r.stop}`}</P> : r.switches.map((s) => (
              <View key={s.channel} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
                <Text style={{ flex: 1, color: c.text }}>{s.word}</Text>
                <Switch style={{ alignSelf: 'center' }} value={s.on} disabled={busy !== ''} onValueChange={(v) => { void set(r, s.channel, v); }} accessibilityLabel={`${r.label}, ${s.word.toLowerCase()}`} />
              </View>))}
          </View>))}
        {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.text}</Note> : null}
      </Card>
      <Card>
        <H2>{d.always_title}</H2><P quiet>{d.always_words}</P>
        {d.always.map((r) => <View key={r.label} style={{ paddingVertical: space.xs }}><Text style={{ color: c.text, fontWeight: '700' }}>{r.label}</Text><P quiet>{r.help}</P></View>)}
      </Card>
    </>
  );
}
