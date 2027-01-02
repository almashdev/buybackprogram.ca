import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Text, View } from 'react-native';
import { useNav } from '../../nav';
import { Badge, Button, Card, Details, Group, H2, Note, P, Panel, Photo, Pressy, Reveal, Row, useTheme } from '../../ui';
import { HIT, motion, radius, space, type } from '../../theme';
import { Estimator } from './Estimator';
import { FormBlock } from './FormBlock';
import { PriceWatch } from './PriceWatch';
import { ShopNews } from './ShopNews';
import { HeroDevices, HeroMark } from './HeroDevices';
import { anchorOf, isPhoneLink, presetModel, presetSpec, shortLink, splitEyebrow, type Block } from './pub';

// One renderer for every doc block (src/features/mobile/doc.ts): the same words and order as the site page, drawn with the kit's components.

/** Opens a link of a doc: a site path on its native screen, an in-page anchor, or a phone, mail, chat or careers link through the phone. */
export function useGo(onAnchor?: (id: string) => void) {
  const { open } = useNav();
  return (to: string) => {
    const a = anchorOf(to);
    if (a !== null) return onAnchor?.(a);
    if (isPhoneLink(to)) { Linking.openURL(to).catch(() => {}); return; }
    open(to);
  };
}

function Eyebrow({ text }: { text: string }) { const { c } = useTheme(); return <Text style={{ color: c.accentInk, fontSize: type.small, fontWeight: '700' }}>{text}</Text>; }

function Hero({ b, go }: { b: Extract<Block, { t: 'hero' }>; go: (to: string) => void }) {
  const { c } = useTheme();
  if (!b.image && !b.cta) return <View style={{ gap: space.s }}><Text accessibilityRole="header" style={{ fontSize: type.h1, fontWeight: '700', color: c.text }}>{b.title}</Text>{b.lead ? <P quiet>{b.lead}</P> : null}</View>;
  return <Panel><HeroBody b={b} go={go} /></Panel>;
}
function HeroBody({ b, go }: { b: Extract<Block, { t: 'hero' }>; go: (to: string) => void }) {
  const { c } = useTheme(), lines = b.title.split('\n');
  return (
    <View style={{ gap: space.l }}>
      <HeroMark />
      <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.display, fontWeight: '700', lineHeight: 40 }}>{lines[0]}{lines[1] ? <Text style={{ color: c.accent }}>{`\n${lines[1]}`}</Text> : null}</Text>
      {b.lead ? <Text style={{ color: c.text2, fontSize: type.h3, lineHeight: 24 }}>{b.lead}</Text> : null}
      <View style={{ gap: space.s }}>
        {b.cta ? <Button kind="accent" title={b.cta.label} onPress={() => go(b.cta!.to)} /> : null}
        {b.cta2 ? <Pressy onPress={() => go(b.cta2!.to)}><View style={{ minHeight: HIT, borderRadius: radius.outer, borderWidth: 1, borderColor: c.text, alignItems: 'center', justifyContent: 'center', padding: space.m }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{b.cta2.label}</Text></View></Pressy> : null}
      </View>
      {b.image === 'bb:devices' ? <HeroDevices /> : b.image ? <Photo uri={b.image} alt={b.alt ?? b.title} /> : null}
    </View>
  );
}

function Faq({ items }: { items: Array<{ q: string; a: string }> }) {
  const { c, reduce } = useTheme(); const [open, setOpen] = useState<number | null>(null);
  return <Card>{items.map((f, i) => <Faq1 key={f.q} f={f} on={open === i} toggle={() => setOpen(open === i ? null : i)} last={i === items.length - 1} c={c} reduce={reduce} />)}</Card>;
}
function Faq1({ f, on, toggle, last, c, reduce }: { f: { q: string; a: string }; on: boolean; toggle: () => void; last: boolean; c: ReturnType<typeof useTheme>['c']; reduce: boolean }) {
  const r = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (reduce) r.setValue(on ? 1 : 0); else Animated.timing(r, { toValue: on ? 1 : 0, duration: motion.t2, useNativeDriver: true }).start(); }, [on, reduce, r]);
  return (
    <View style={{ borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <Pressy label={f.q} onPress={toggle}><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m, paddingVertical: space.s }}>
        <Text accessibilityState={{ expanded: on }} style={{ flex: 1, color: c.text, fontSize: type.body, fontWeight: '600' }}>{f.q}</Text>
        <Animated.Text style={{ color: c.accent, fontSize: type.h2, transform: [{ rotate: r.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }] }}>+</Animated.Text></View></Pressy>
      {on ? <Reveal><Text style={{ color: c.text2, fontSize: type.body, lineHeight: 22, paddingBottom: space.m }}>{f.a}</Text></Reveal> : null}
    </View>
  );
}

/** The links of a page as rows, the first eight in view and the rest one tap away. */
function Links({ items, go }: { items: Array<{ label: string; to: string }>; go: (to: string) => void }) {
  const [all, setAll] = useState(false); const seen = new Set<string>();
  const rows = items.filter((l) => !seen.has(l.label) && seen.add(l.label)), short = !all && rows.length > 10;
  return <View style={{ gap: space.s }}><Group items={(short ? rows.slice(0, 8) : rows).map((l) => ({ title: shortLink(l.label), onPress: () => go(l.to) }))} />{short ? <Button kind="quiet" title={`Show all ${rows.length}`} onPress={() => setAll(true)} /> : null}</View>;
}
/** A table: two columns read as facts, more columns as one row each with the column names. It never runs off the screen. */
function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  const { c } = useTheme();
  const two = head.length === 2 && rows.every((r) => r[0] && rows.filter((x) => x[0] === r[0]).length === 1);
  // a small price grid fits a phone as it is
  if (!two && head.length <= 5 && rows.every((r) => r.every((x) => x.length <= 9))) return <Card>{[head, ...rows].map((r, k) => <View key={k} style={{ flexDirection: 'row', gap: space.xs, paddingVertical: space.s, borderTopWidth: k ? 1 : 0, borderColor: c.line }}>{r.map((x, j) => <Text key={j} style={{ flex: 1, color: k ? c.text : c.text2, fontSize: type.small, fontWeight: k && j ? '400' : '600', textAlign: j ? 'right' : 'left' }}>{x}</Text>)}</View>)}</Card>;
  return <Card>{two ? <Details rows={rows.map((r) => [r[0]!, r[1] ?? ''])} /> : rows.map((r, k) => <Row key={k} title={r[0] ?? ''} detail={r.slice(1).map((x, j) => (x ? `${head[j + 1] ?? ''}: ${x}` : '')).filter(Boolean).join('\n')} />)}</Card>;
}

const PanelTitle = ({ text }: { text: string }) => { const { c } = useTheme(); return <Text style={{ color: c.text, fontSize: type.h2, fontWeight: '600', textAlign: 'center' }}>{text}</Text>; };

export function BlockView({ b, i, path, go }: { b: Block; i: number; path: string; go: (to: string) => void }) {
  const { c } = useTheme();
  const body = (() => {
    switch (b.t) {
      case 'hero': return <Hero b={b} go={go} />;
      case 'h2': { const { eyebrow, heading } = splitEyebrow(b.text); return <View style={{ gap: 2, paddingTop: space.m }}>{eyebrow ? <Eyebrow text={eyebrow} /> : null}<H2>{heading}</H2></View>; }
      case 'p': return <P>{b.text}</P>;
      case 'list': return <View style={{ gap: space.xs }}>{b.items.map((t, k) => <View key={`${k}${t}`} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ color: c.accent, fontSize: type.body }}>{'•'}</Text><Text style={{ flex: 1, color: c.text, fontSize: type.body, lineHeight: 22 }}>{t}</Text></View>)}</View>;
      case 'steps': return <View style={{ gap: space.s }}>{b.items.map((s, k) => <Reveal key={s.title} i={k}><Card><Text style={{ color: c.accentInk, fontSize: type.small, fontWeight: '700', }}>{`${b.word ?? 'Step'} ${k + 1}`}</Text><Text style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{s.title}</Text>{s.text ? <P quiet>{s.text}</P> : null}</Card></Reveal>)}</View>;
      case 'cards': return <View style={{ gap: space.m }}>{b.items.map((x, k) => (
        <Reveal key={`${x.title}${k}`} i={k}><Card onPress={x.to ? () => go(x.to!) : undefined}>
          {x.image !== undefined ? <Photo uri={x.image} alt={x.alt ?? x.title} ratio={1} /> : null}
          {x.badge ? <Badge>{x.badge}</Badge> : null}<Text style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{x.title}</Text>{x.text ? <P quiet>{x.text}</P> : null}</Card></Reveal>))}</View>;
      case 'faq': return <Faq items={b.items} />;
      case 'image': return b.face ? <View style={{ width: 144 }}><Photo uri={b.url} alt={b.alt} ratio={1} /></View> : <Photo uri={b.url} alt={b.alt} ratio={4 / 3} />;
      case 'links': return <Links items={b.items} go={go} />;
      case 'table': return <Table head={b.head} rows={b.rows} />;
      case 'stat': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((s) => <View key={s.label} style={{ flexBasis: s.value.length > 14 ? '100%' : '45%', flexGrow: 1, flexShrink: 1, backgroundColor: c.card, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, padding: space.m }}><Text style={{ color: c.accentInk, fontSize: s.value.length > 14 ? type.h3 : type.h2, fontWeight: '700' }}>{s.value}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{s.label}</Text></View>)}</View>;
      case 'cta': return <Panel center>{b.text ? <PanelTitle text={b.text} /> : null}<Button kind="accent" title={b.label} onPress={() => go(b.to)} /></Panel>;
      case 'estimator': return <Estimator preset={presetModel(path)} spec={presetSpec(path)} path={path} />;
      case 'price_watch': return <Card><H2>{b.title}</H2><P quiet>{b.text}</P><PriceWatch devices={b.devices ?? [{ model: b.model, name: b.name, storages: b.storages }]} conditions={b.conditions} start={presetSpec(path) ?? undefined} agree={b.agree} path={path} /></Card>;
      case 'shop_news': return <Card><H2>{b.title}</H2><P quiet>{b.text}</P><ShopNews kinds={b.kinds} start={b.start} agree={b.agree} path={path} /></Card>;
      case 'form': return <Card><FormBlock form={b} path={path} /></Card>;
      case 'note': return <Note kind={b.kind}>{b.text}</Note>;
    }
  })();
  return <Reveal i={Math.min(i, 6)}>{body}</Reveal>;
}
