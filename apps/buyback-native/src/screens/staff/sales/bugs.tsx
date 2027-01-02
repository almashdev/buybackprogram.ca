import { useState } from 'react';
import { Button, H1, P, Row, Screen, Card } from '../../../ui';
import { useNav } from '../../../nav';
import type { ScreenProps } from '../../types';
import { ActionForm, Chips, Kv, Load, Pulled, Section, Tone, useLoad, type ActionDef } from './kit';
import { matches, upFirst, when, words } from './logic';
import { DataPhoto } from './files';

/* eslint-disable @typescript-eslint/no-explicit-any */
type R = Record<string, any>;
const SEVERITY: Record<string, string> = { blocks_work: 'Blocks work', annoying: 'Annoying', cosmetic: 'Cosmetic' };

/** /staff/bug-reports: the reports this person sent (an Admin sees every report), newest first. */
export function StaffBugReports({ query }: ScreenProps) {
  const [status, setStatus] = useState(['open', 'new', 'triaged', 'fixed', 'wont_fix'].includes(query.status ?? '') ? query.status! : 'open');
  const s = useLoad<{ role: string; reports: R[]; counts: R }>(`/staff/bug-reports?status=${status}`, 30000); const { open } = useNav();
  return (
    <Load s={s}>{(d) => (
      <Pulled data={d.reports} keyOf={(b) => String(b.id)} reload={s.reload} searchLabel="Search bug reports" search={(b, q) => matches([b.number, b.happened, b.page_path, b.reporter?.name], q)} empty={{ title: 'No bug reports here.' }}
        header={<><H1>Bug reports</H1><P quiet>{d.role === 'admin' ? 'Every report, newest first. Open one to triage it.' : 'The reports you sent and where each one stands.'}</P>
          <Button title="Report a bug" onPress={() => open('/app/report-bug')} />
          <Chips value={status} onPick={setStatus} items={[{ id: 'open', label: 'Open' }, ...(['new', 'triaged', 'fixed', 'wont_fix'] as const).map((k) => ({ id: k, label: upFirst(words(k)), n: d.counts[k] ?? 0 }))]} /></>}
        render={(b) => (
          <Card onPress={() => open(`/staff/bug-reports/${b.id}`)}>
            <Row title={b.number} detail={`${b.reporter?.name ?? ''} · ${SEVERITY[b.severity] ?? b.severity} · ${b.page_path}`} trailing={when(b.created_at)} />
            <P quiet>{b.happened}</P><Tone tone={b.status === 'new' ? 'bad' : 'ok'}>{words(b.status)}</Tone>
          </Card>)} />
    )}</Load>
  );
}

/** /staff/bug-reports/[id]: one report. An Admin triages it here. */
export function StaffBugReport({ params }: ScreenProps) {
  const s = useLoad<{ report: R; role: string; triage: ActionDef | null }>(`/staff/bug-reports/${params.id}`, 30000);
  return (
    <Load s={s}>{(d) => { const b = d.report; return (
      <Screen>
        <H1>{`Bug report ${b.number}`}</H1><P quiet>{`Sent ${when(b.created_at)} by ${b.reporter?.name ?? 'staff'} from ${b.page_path}. Status: ${words(b.status)}.`}</P>
        <Section title="What happened"><Kv rows={[['What happened', b.happened], ['Expected', b.expected], ['Steps', b.steps]]} /></Section>
        {b.screenshots?.length ? <Section title="Pictures">{b.screenshots.map((_: R, i: number) => <DataPhoto key={i} path={`/staff/bug-reports/${b.id}/shot/${i}`} alt={`Picture ${i + 1}`} />)}</Section> : null}
        {b.client_logs?.length ? <Section title="The browser's last errors">{b.client_logs.map((l: R, i: number) => <P key={i} quiet>{`${l.kind}: ${l.msg}${l.url ? ` (${l.url})` : ''}`}</P>)}</Section> : null}
        {d.triage ? <Section title="Triage"><ActionForm a={d.triage} onDone={s.reload} /></Section> : b.admin_notes ? <Section title="Note from an Admin"><P>{b.admin_notes}</P></Section> : null}
      </Screen>); }}</Load>
  );
}
