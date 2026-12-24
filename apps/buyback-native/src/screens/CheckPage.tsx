import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { bySection, type Item, type Result } from '../api';
import { Badge, Button, Card, Field, H1, Note, P, Row, Screen, Sheet, useTheme } from '../ui';
import { space, type } from '../theme';
import { WORD } from './check';

/** One check on the page: where you are, what is checked, the answer, and the way to the check before and to the whole list. */
export function CheckPage({ item, at, total, answered, err, children, prev, list }: { item: Item; at: number; total: number; answered: number; err: string | null; children: ReactNode; prev: (() => void) | null; list: () => void }) {
  const { c } = useTheme();
  return (
    <Screen>
      <View style={{ gap: space.s }}>
        <Text style={{ color: c.text2, fontSize: type.small }}>{`${item.section}. Check ${at + 1} of ${total}`}</Text>
        <View accessibilityRole="progressbar" accessibilityLabel={`${answered} of ${total} checks done`} accessibilityValue={{ min: 0, max: total, now: answered }} style={{ height: 6, borderRadius: 3, backgroundColor: c.line, overflow: 'hidden' }}><View style={{ height: 6, width: `${Math.round((answered / total) * 100)}%`, backgroundColor: '#F59E0B' }} /></View>
      </View>
      <H1>{item.label}</H1>
      {item.help ? <P quiet>{item.help}</P> : null}
      {children}
      {err ? <Note kind="bad">{err}</Note> : null}
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {prev ? <View style={{ flex: 1 }}><Button kind="quiet" title="Check before" onPress={prev} /></View> : null}
        <View style={{ flex: 1 }}><Button kind="quiet" title="All checks" onPress={list} /></View>
      </View>
    </Screen>
  );
}

/** Every check with its answer; a tap opens it again. */
export function CheckList({ items, results, open, head, foot }: { items: Item[]; results: Record<string, Result>; open: (k: number) => void; head: ReactNode; foot: ReactNode }) {
  return (
    <Screen>
      {head}{foot}
      {bySection(items).map((g) => <Card key={g.section}><Badge>{g.section}</Badge>{g.items.map((i, n) => <Row key={i.key} title={i.label} last={n === g.items.length - 1} trailing={WORD[results[i.key]?.outcome ?? ''] ?? 'Not done'} onPress={() => open(items.indexOf(i))} />)}</Card>)}
    </Screen>
  );
}

/** Skipping always takes a reason of at least five letters, as on the website. */
export function SkipButton({ onSkip, busy, quick }: { onSkip: (why: string) => void; busy: boolean; quick: string[] }) {
  const [open, setOpen] = useState(false); const [why, setWhy] = useState('');
  const go = (w: string) => { setOpen(false); setWhy(''); onSkip(w); };
  return (
    <>
      <Button kind="quiet" title="Skip this check" busy={busy} onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title="Why do you skip it?">
        {quick.map((q, i) => <Row key={q} title={q} last={i === quick.length - 1} onPress={() => go(q)} />)}
        <Field label="Another reason" value={why} onChangeText={setWhy} maxLength={300} />
        <Button title="Skip with this reason" disabled={why.trim().length < 5} onPress={() => go(why.trim())} />
      </Sheet>
    </>
  );
}
