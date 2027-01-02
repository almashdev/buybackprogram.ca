import { useRef, useState } from 'react';
import { Switch, View } from 'react-native';
import { Done } from '@almash/kit/native-app/Done';
import { Button, Card, Disclosure, H1, Note, P, Row, Screen, success } from '../../../ui';
import { api } from '../../../session';
import { useNav } from '../../../nav';
import { HIT, space } from '../../../theme';
import type { ScreenProps } from '../../types';
import { Load, Section, useLoad } from './kit';
import { KIND, when } from './logic';

interface Look { subject: string; version: string; night: boolean; days: number; count: number; rows: Array<{ id: string; name: string | null; email: string; kind: string; since: string; text: string }>; out: Array<{ id: string; name: string | null; kind: string; since: string; why: string }> }
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** /staff/inbox/write: one message to everybody who waits. First who and the exact words, a switch to leave a person out, then Send. */
export function StaffInboxWrite(_p: ScreenProps) {
  const s = useLoad<Look>('/staff/inbox/write'), { open } = useNav();
  const [out, setOut] = useState<string[]>([]), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null), going = useRef(false);
  return (
    <Load s={s}>{(d) => {
      const ids = d.rows.map((r) => r.id).filter((id) => !out.includes(id)), why = d.night ? 'It is night. Write to them in the morning.' : ids.length ? '' : 'Nobody is switched on.';
      const send = async () => {
        if (going.current) return;
        going.current = true; setBusy(true);
        const r = await api.post<{ message: string }>('staff', '/staff/inbox/write', { ids, version: d.version });
        going.current = false; setBusy(false);
        setSaid(r.ok ? { ok: true, text: r.data.message } : { ok: false, text: r.error }); // refused: the switches stay as they are
        if (r.ok) { success(); void s.reload(); }
      };
      return (
        <Screen onRefresh={s.reload}>
          <H1>Write to everybody who waits</H1>
          <P quiet>Read who gets it and the words. Switch a person off to leave them out. Then send once.</P>
          {said?.ok ? <Done tap={false}>{said.text}</Done> : null}
          {d.rows.length ? <P>{d.count > d.rows.length ? `The first ${d.rows.length} of ${d.count}, the longest wait first.` : `${people(d.count)}, the longest wait first.`}</P>
            : <P>{`Nobody to write to now. Everybody who wrote in the last ${d.days} days has an answer, or is with a person or an agent, or had an email from us today.`}</P>}
          {d.rows.map((r) => <Card key={r.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT }}>
              <View style={{ flex: 1 }}><Row title={r.name || r.email} detail={`${KIND[r.kind] ?? 'Message'}, ${r.email}, waits since ${when(r.since)}`} last /></View>
              <Switch accessibilityLabel={`Write to ${r.name || r.email}`} value={!out.includes(r.id)} onValueChange={(on) => setOut((o) => on ? o.filter((x) => x !== r.id) : [...o, r.id])} />
            </View>
            <Disclosure title="The exact email"><P>{d.subject}</P><P>{r.text}</P></Disclosure></Card>)}
          {d.rows.length ? <><Button title={`Send to ${people(ids.length)}`} busy={busy} disabled={!!why} onPress={send} />{why ? <P quiet>{why}</P> : null}</> : null}
          {said && !said.ok ? <Note kind="bad">{said.text}</Note> : null}
          <Section title="Left out">{d.out.length ? d.out.map((r) => <Row key={r.id} title={r.name || 'No name given'} detail={r.why} trailing={when(r.since)} onPress={() => open(`/staff/leads/${r.id}`)} />) : <P quiet>Nobody is left out.</P>}</Section>
        </Screen>);
    }}</Load>
  );
}
