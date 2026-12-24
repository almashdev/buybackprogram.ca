import { useEffect, useRef, useState } from 'react';
import { Animated, Linking, ScrollView, Text, View } from 'react-native';
import { BRAND } from '../../theme';
import { useNav } from '../../nav';
import { Badge, Button, Card, H2, Note, P, Photo, Pressy, Reveal, useTheme } from '../../ui';
import { HIT, motion, radius, space, type } from '../../theme';
import { Estimator } from './Estimator';
import { FormBlock } from './FormBlock';
import { PriceWatch } from './PriceWatch';
import { HeroDevices, HeroMark } from './HeroDevices';
import { anchorOf, isPhoneLink, presetModel, presetSpec, splitEyebrow, type Block } from './pub';

// One renderer for every doc block (src/features/mobile/doc.ts): the same words and order as the site page, drawn with the kit's components.
const NAVY = BRAND.light.ink, AMBER = BRAND.light.accent;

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

function Eyebrow({ text, dark }: { text: string; dark?: boolean }) { const { c } = useTheme(); return <Text style={{ color: dark ? AMBER : c.accentInk, fontSize: type.small, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' }}>{text}</Text>; }

function Hero({ b, go }: { b: Extract<Block, { t: 'hero' }>; go: (to: string) => void }) {
  const { c } = useTheme();
  if (!b.image && !b.cta) return <View style={{ gap: space.s }}><Text accessibilityRole="header" style={{ fontSize: type.h1, fontWeight: '700', color: c.text }}>{b.title}</Text>{b.lead ? <P quiet>{b.lead}</P> : null}</View>;
  const lines = b.title.split('\n');
  return (
    <View style={{ backgroundColor: NAVY, borderRadius: radius.outer, padding: space.xl, gap: space.l, overflow: 'hidden' }}>
      <HeroMark />
      <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: type.display, fontWeight: '700', lineHeight: 40 }}>{lines[0]}{lines[1] ? <Text style={{ color: AMBER }}>{`\n${lines[1]}`}</Text> : null}</Text>
      {b.lead ? <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: type.h3, lineHeight: 24 }}>{b.lead}</Text> : null}
      <View style={{ gap: space.s }}>
        {b.cta ? <Button kind="accent" title={b.cta.label} onPress={() => go(b.cta!.to)} /> : null}
        {b.cta2 ? <Pressy onPress={() => go(b.cta2!.to)}><View style={{ minHeight: HIT, borderRadius: radius.outer, borderWidth: 1, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', padding: space.m }}><Text style={{ color: '#FFFFFF', fontSize: type.body, fontWeight: '600' }}>{b.cta2.label}</Text></View></Pressy> : null}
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

function Chips({ items, go }: { items: Array<{ label: string; to: string }>; go: (to: string) => void }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{items.map((l) => <Pressy key={l.to + l.label} role="link" label={l.label} onPress={() => go(l.to)}><View style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: 999, borderWidth: 1, borderColor: c.accent, backgroundColor: 'rgba(245,158,11,0.05)' }}><Text style={{ color: c.text, fontSize: type.small, fontWeight: '600' }}>{l.label}</Text></View></Pressy>)}</View>;
}

export function BlockView({ b, i, path, go }: { b: Block; i: number; path: string; go: (to: string) => void }) {
  const { c } = useTheme();
  const body = (() => {
    switch (b.t) {
      case 'hero': return <Hero b={b} go={go} />;
      case 'h2': { const { eyebrow, heading } = splitEyebrow(b.text); return <View style={{ gap: 2, paddingTop: space.m }}>{eyebrow ? <Eyebrow text={eyebrow} /> : null}<H2>{heading}</H2></View>; }
      case 'p': return <P>{b.text}</P>;
      case 'list': return <View style={{ gap: space.xs }}>{b.items.map((t, k) => <View key={`${k}${t}`} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ color: c.accent, fontSize: type.body }}>{'•'}</Text><Text style={{ flex: 1, color: c.text, fontSize: type.body, lineHeight: 22 }}>{t}</Text></View>)}</View>;
      case 'steps': return <View style={{ gap: space.s }}>{b.items.map((s, k) => <Reveal key={s.title} i={k}><Card><Text style={{ color: c.accentInk, fontSize: type.small, fontWeight: '700', textTransform: 'uppercase' }}>{`Step ${String(k + 1).padStart(2, '0')}`}</Text><Text style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{s.title}</Text>{s.text ? <P quiet>{s.text}</P> : null}</Card></Reveal>)}</View>;
      case 'cards': return <View style={{ gap: space.m }}>{b.items.map((x, k) => (
        <Reveal key={`${x.title}${k}`} i={k}><Card onPress={x.to ? () => go(x.to!) : undefined}>
          {x.image ? <Photo uri={x.image} alt={x.alt ?? x.title} ratio={1} /> : null}
          {x.badge ? <Badge>{x.badge}</Badge> : null}<Text style={{ color: c.text, fontSize: type.h3, fontWeight: '600' }}>{x.title}</Text>{x.text ? <P quiet>{x.text}</P> : null}</Card></Reveal>))}</View>;
      case 'faq': return <Faq items={b.items} />;
      case 'image': return <Photo uri={b.url} alt={b.alt} ratio={4 / 3} />;
      case 'links': return <Chips items={b.items} go={go} />;
      case 'table': return <ScrollView horizontal showsHorizontalScrollIndicator={false}><View style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.inner }}>
        <View style={{ flexDirection: 'row', backgroundColor: c.surface }}>{b.head.map((h, k) => <Text key={`${k}${h}`} style={{ width: 130, padding: space.s, color: c.text, fontWeight: '700', fontSize: type.small }}>{h}</Text>)}</View>
        {b.rows.map((r, k) => <View key={k} style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.line }}>{r.map((cell, j) => <Text key={j} style={{ width: 130, padding: space.s, color: c.text, fontSize: type.small }}>{cell}</Text>)}</View>)}</View></ScrollView>;
      case 'stat': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((s) => <View key={s.label} style={{ minWidth: '45%', flexGrow: 1, backgroundColor: c.card, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, padding: space.m }}><Text style={{ color: c.accentInk, fontSize: type.h2, fontWeight: '700' }}>{s.value}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{s.label}</Text></View>)}</View>;
      case 'cta': return <View style={{ backgroundColor: NAVY, borderRadius: radius.outer, padding: space.xl, gap: space.m, alignItems: 'center' }}>{b.text ? <Text style={{ color: '#FFFFFF', fontSize: type.h2, fontWeight: '600', textAlign: 'center' }}>{b.text}</Text> : null}<Button kind="accent" title={b.label} onPress={() => go(b.to)} /></View>;
      case 'estimator': return <Estimator preset={presetModel(path)} spec={presetSpec(path)} path={path} />;
      case 'price_watch': return <Card><H2>{b.title}</H2><P quiet>{b.text}</P><PriceWatch devices={[{ model: b.model, name: b.name, storages: b.storages }]} conditions={b.conditions} start={presetSpec(path) ?? undefined} agree={b.agree} path={path} /></Card>;
      case 'form': return <Card><FormBlock form={b} path={path} /></Card>;
      case 'note': return <Note kind={b.kind}>{b.text}</Note>;
    }
  })();
  return <Reveal i={Math.min(i, 6)}>{body}</Reveal>;
}
