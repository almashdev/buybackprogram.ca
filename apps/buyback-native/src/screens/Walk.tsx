import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Item, Mark, Result } from '../api';
import { Button, Card, H1, Note, P, Screen, success, useTheme } from '../ui';
import { space } from '../theme';

/** One check at a time, for a seller's self-test and for staff's intake checklist. The checks that need a phone sensor are
 *  answered by hand here and sent marked as typed in ("manual"), so the grade can tell them from a sensor reading. */
export function Walk({ items, results, save, finish, finishLabel, who }: {
  items: Item[]; results: Record<string, Result>; save: (m: Mark) => Promise<string | null>; finish: () => Promise<string | null>; finishLabel: string; who: 'seller' | 'staff';
}) {
  const { c } = useTheme();
  const [done, setDone] = useState<Record<string, true>>({});
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const todo = items.filter((i) => !results[i.key] && !done[i.key]);
  const cur = todo[0];
  const send = async (m: Mark) => { setBusy(true); const e = await save({ ...m, value: { manual: true } }); setBusy(false); if (e) return setErr(e); setErr(null); success(); setDone((d) => ({ ...d, [m.item]: true })); };
  const total = items.length, answered = total - todo.length;
  if (!cur) {
    return (
      <ScrollView><Screen>
        <H1>{answered} of {total} checks done</H1>
        <P>{who === 'seller' ? 'Send your results. Your final offer is only set after we inspect the phone, so these answers help us be fast and fair.' : 'Finish the checklist. Anything missing is listed on the site.'}</P>
        {err ? <Note kind="bad">{err}</Note> : null}
        <Button title={finishLabel} busy={busy} onPress={async () => { setBusy(true); const e = await finish(); setBusy(false); if (e) setErr(e); }} />
      </Screen></ScrollView>
    );
  }
  const choices = cur.choices && cur.choices.length ? cur.choices : null;
  return (
    <ScrollView><Screen>
      <Text accessibilityLabel={`Check ${answered + 1} of ${total}`} style={{ color: c.text2, fontSize: 13 }}>{cur.section} · {answered + 1} of {total}</Text>
      <H1>{cur.label}</H1>
      {cur.help ? <P quiet>{cur.help}</P> : null}
      <Card>
        <View style={{ gap: space.s }}>
          {choices
            ? choices.map((o) => <Button key={o.id} title={o.label} busy={busy} onPress={() => send({ item: cur.key, choice: o.id })} />)
            : (<>
                <Button title="Works" busy={busy} onPress={() => send({ item: cur.key, outcome: 'pass' })} />
                <Button title="Does not work" busy={busy} onPress={() => send({ item: cur.key, outcome: 'fail' })} />
              </>)}
          <Button kind="quiet" title="This phone does not have it" busy={busy} onPress={() => send({ item: cur.key, outcome: 'unsupported' })} />
          <Button kind="quiet" title="Skip this one" busy={busy} onPress={() => send({ item: cur.key, outcome: 'skipped', skip_reason: who === 'seller' ? 'Skipped by the seller in the app' : 'Skipped by staff in the app' })} />
        </View>
      </Card>
      {err ? <Note kind="bad">{err}</Note> : null}
    </Screen></ScrollView>
  );
}
