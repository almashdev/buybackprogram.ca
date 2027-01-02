import { useState } from 'react';
import { api } from '../../session';
import { useNav } from '../../nav';
import { Button, H1, H2, P, Reveal, Screen } from '../../ui';
import type { ScreenProps } from '../types';
import { Async, Field, Msg, Pick, Section, useDo, useLoad } from './kit';

interface CallVM { minutes: number; days: Array<{ day: string; times: Array<{ value: string; label: string }> }>; first_name?: string; phone_end?: string | null; has_email?: boolean;
  call?: { when: string; with: string; started: boolean } | null; last?: { when: string; cancelled: boolean } | null }
const BANDS = ['', '10 to 25', '26 to 50', '51 to 100', '101 to 250', 'More than 250'];

/** /book-a-call and /call/[token]: pick a time for a call with our team; by the private link also move or cancel it. */
export function SellerCall({ params }: ScreenProps) {
  const token = params.token ?? null, { open } = useNav();
  const st = useLoad(() => api.get<CallVM>('public', `/seller/call${token ? `/${encodeURIComponent(token)}` : ''}`), [token]);
  const [v, setV] = useState<Record<string, string>>({}), [moving, setMoving] = useState(false), [ending, setEnding] = useState(false), [missing, setMissing] = useState<string[]>([]), d = useDo();
  const set = (k: string) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  async function send(what: 'book' | 'move' | 'cancel', p: CallVM) {
    const need: Array<[string, string]> = what === 'cancel' ? [] : [['at', 'A time for the call'], ...(token ? (what === 'book' && !p.phone_end ? [['phone', 'Your phone number'] as [string, string]] : []) : [['name', 'Your name'], ['phone', 'Your phone number'], ['email', 'Your email address']] as Array<[string, string]>)];
    const out = need.filter(([k]) => !v[k]?.trim()).map(([, t]) => t);
    setMissing(out); if (out.length) return;
    const { day: _day, ...body } = v;
    const r = await d.run(() => api.post<{ token: string | null }>('public', '/seller/call', token ? { ...body, token, do: what } : { ...body, path: '/book-a-call' }), () => (what === 'cancel' ? 'Your call is cancelled.' : what === 'move' ? 'Your call has a new time.' : 'Your call is booked.'));
    if (!r) { await st.reload(); return; }
    setV({}); setMoving(false); setEnding(false);
    if (!token && r.token) open(`/call/${r.token}`); else await st.reload();
  }
  return (
    <Screen>
      <Async st={st}>{(p) => {
        const day = p.days.find((x) => x.day === v.day) ?? p.days[0], c = p.call;
        if (c && !moving) return (
          <>
            <Reveal><H1>Your call is booked</H1></Reveal>
            <Section i={1}><H2>{c.when}</H2><P>{`${c.with} from our team calls you on the number ending in ${p.phone_end}. It takes about ${p.minutes} minutes. Times are Toronto times.`}</P></Section>
            <Msg m={d.msg} />
            {c.started ? <P>Your call is now. Keep your phone near you.</P> : ending ? <Section title="Cancel this call?"><Button kind="danger" title="Yes, cancel the call" busy={d.busy} onPress={() => { void send('cancel', p); }} /><Button kind="quiet" title="Keep the call" onPress={() => setEnding(false)} /></Section> : <>
              {p.days.length ? <Button kind="quiet" title="Move the call" onPress={() => { d.clear(); setMissing([]); setMoving(true); }} /> : null}
              <Button kind="quiet" title="Cancel the call" onPress={() => { d.clear(); setEnding(true); }} /></>}
          </>);
        return (
          <>
            <Reveal><H1>{c ? 'Move your call' : 'Book a call'}</H1></Reveal>
            <P quiet>{c ? `Your call is on ${c.when}. Pick the new time.` : p.last?.cancelled ? `The call of ${p.last.when} is cancelled. You can pick another time here.` : `Pick a time and we call you. It takes about ${p.minutes} minutes.`}</P>
            {day ? (
              <Section i={1}>
                <Pick label="Day" value={day.day} options={p.days.map((x) => ({ value: x.day, label: x.day }))} onChange={(x) => setV((o) => ({ ...o, day: x, at: '' }))} />
                <Pick label="Time (Toronto)" value={v.at ?? ''} options={[{ value: '', label: 'Choose a time' }, ...day.times]} onChange={set('at')} />
                {token ? null : <><Field label="Your name" value={v.name ?? ''} onChangeText={set('name')} autoComplete="name" maxLength={120} /><Field label="Company (optional)" value={v.company ?? ''} onChangeText={set('company')} maxLength={160} /></>}
                {c ? null : token && p.phone_end ? <P quiet>{`We call you on the number ending in ${p.phone_end}.`}</P> : <Field label="Phone number we call" value={v.phone ?? ''} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" maxLength={40} />}
                {c || (token && p.has_email) ? null : <Field label={token ? 'Email address for the invite (optional)' : 'Email address'} value={v.email ?? ''} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} />}
                {token ? null : <Pick label="How many devices? (optional)" value={v.device_count ?? ''} options={BANDS.map((b) => ({ value: b, label: b || 'Choose one' }))} onChange={set('device_count')} />}
                {c ? null : <Field label="What should we know before the call? (optional)" value={v.note ?? ''} onChangeText={set('note')} multiline numberOfLines={3} maxLength={500} />}
                <Button title={c ? 'Move the call' : 'Book the call'} busy={d.busy} onPress={() => { void send(c ? 'move' : 'book', p); }} />
                {missing.length ? <Msg m={{ ok: false, text: `Still needed: ${missing.join(', ')}.` }} /> : null}<Msg m={d.msg} />
                {c ? <Button kind="quiet" title="Keep the time" onPress={() => setMoving(false)} /> : token ? null : <Button kind="quiet" title="Privacy policy" onPress={() => open('/privacy')} />}
              </Section>
            ) : <Section i={1}><P>No time is open right now. Send us a message and we call you back.</P><Button title="Send a message" onPress={() => open('/contact')} /></Section>}
          </>);
      }}</Async>
    </Screen>);
}
