import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { money, type Catalogue, type Meta, type Quote as Q } from '../api';
import { api } from '../session';
import { Button, Card, H1, Note, P, Screen, Skeleton, useTheme } from '../ui';
import { space } from '../theme';

const Pick = ({ on, label, set }: { on: boolean; label: string; set: () => void }) => <Button kind={on ? 'primary' : 'quiet'} title={label} onPress={set} />;

/** A price from the same table as the site: model, storage, condition. No account; nothing is kept on the phone. */
export function Quote({ meta, openSite }: { meta: Meta | null; openSite: (url: string) => void }) {
  const { c } = useTheme();
  const [cat, setCat] = useState<Catalogue | null>(null); const [err, setErr] = useState<string | null>(null);
  const [model, setModel] = useState(''); const [storage, setStorage] = useState(''); const [cond, setCond] = useState(''); const [locked, setLocked] = useState(false);
  const [q, setQ] = useState<Q | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { api.catalogue().then((r) => (r.ok ? setCat(r.data) : setErr(r.error))); }, []);
  if (!cat && !err) return <Screen><Skeleton rows={4} /></Screen>;
  const models = (cat?.types ?? []).flatMap((t) => t.models);
  const m = models.find((x) => x.slug === model);
  const ready = !!(m && storage && cond);
  const go = async () => { setBusy(true); setErr(null); const r = await api.quote({ model, storage, condition: cond, carrier_locked: locked, quantity: 1 }); setBusy(false); if (r.ok) setQ(r.data); else setErr(r.error); };
  if (q) {
    return (
      <ScrollView><Screen>
        <H1>{q.ask_us || q.unit_price_cents === null ? 'Ask us for a price' : money(q.unit_price_cents)}</H1>
        <P>{[q.model_name, q.storage].filter(Boolean).join(' · ')}</P>
        <P quiet>{q.ask_us ? 'We do not have a fixed price for this one. Send it on the site and a person will reply.' : `This is our price for the condition you chose. The final offer is set after we inspect the phone.${q.valid_until ? ` Good until ${q.valid_until.slice(0, 10)}.` : ''}`}</P>
        <Button title="Sell it on the site" onPress={() => openSite(`${meta?.site ?? 'https://buybackprogram.ca'}/sell`)} />
        <Button kind="quiet" title="Check another phone" onPress={() => setQ(null)} />
      </Screen></ScrollView>
    );
  }
  return (
    <ScrollView><Screen>
      <H1>What is your phone worth?</H1>
      {err ? <Note kind="bad">{err}</Note> : null}
      <Text style={{ color: c.text2, fontSize: 13, fontWeight: '600' }}>Model</Text>
      <View style={{ gap: space.s }}>{models.map((x) => <Pick key={x.slug} on={x.slug === model} label={x.name} set={() => { setModel(x.slug); setStorage(''); }} />)}</View>
      {m ? <><Text style={{ color: c.text2, fontSize: 13, fontWeight: '600' }}>Storage</Text><View style={{ gap: space.s }}>{m.storages.map((s) => <Pick key={s} on={s === storage} label={s} set={() => setStorage(s)} />)}</View></> : null}
      {m ? <><Text style={{ color: c.text2, fontSize: 13, fontWeight: '600' }}>Condition</Text><View style={{ gap: space.s }}>{(cat?.conditions ?? []).map((x) => <Card key={x.id}><Pick on={x.id === cond} label={x.label} set={() => setCond(x.id)} /><P quiet>{x.summary}</P></Card>)}</View></> : null}
      {m ? <Pick on={locked} label={locked ? 'Locked to a carrier: yes' : 'Locked to a carrier: no'} set={() => setLocked(!locked)} /> : null}
      <Button title="Get my price" busy={busy} disabled={!ready} onPress={go} />
    </Screen></ScrollView>
  );
}
