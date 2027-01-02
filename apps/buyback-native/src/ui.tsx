// The app's one component set. Most pieces come from the kit (REQ-094). Those drawn here decide whether the app feels native: Screen (clear
// of the notch, the bar and the keyboard), Sheet (scrolls, and rises with the keyboard), Row, Group and Details (lists as in the phone's
// own Settings), Chips and Segments (choices), SearchBox, and the plain states (Trouble, Empty, Photo). Screens import only this file.
import { Children, cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactElement, type ReactNode, type Ref, type RefObject } from 'react';
import { ActivityIndicator, Animated, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type FlatList, type FlatListProps } from 'react-native';
import { NavigationContext, useScrollToTop } from '@react-navigation/native';
import { fit } from '@almash/kit/select/match';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge as KitBadge, Card as KitCard, Field, H2, P, Pressy } from '@almash/kit/native-app/ui';
import { DateField } from '@almash/kit/src/native-app/rn/DateField.tsx';
import { HIT, radius, space, ThemeProvider, type, useTheme } from '@almash/kit/native-app/theme';
import { ON_ACCENT, PANEL, SEGMENT_DARK } from './theme';
import type { PullAction } from '@almash/kit/native-app/pull-actions';
import { PullActionsList as KitList } from '@almash/kit/native-app/PullActions';
import { useBarActs } from '@almash/kit/native-app/bar';
// what a page under the bar is made of; the kit's own Screen has no pull to refresh and keeps no room for our tabs
import { HeadCtx, ScrollOff, useBarScroll } from '@almash/kit/src/native-app/rn/bar-head.ts';
import { BarTitle, GlideScroll } from '@almash/kit/src/native-app/rn/bar-title.tsx';
import { usePullHold } from '@almash/kit/src/native-app/rn/hold.ts';
import { BarSearch } from './bar';
import { upFirst } from './screens/staff/sales/logic';
import { Icon, type IconName } from './icons';

export { H1 } from './bar';
export { DateField };
export { Field, H2, Note, P, Pressy, Reveal, Skeleton, success } from '@almash/kit/native-app/ui';
export { ThemeProvider, useTheme } from '@almash/kit/native-app/theme';
export { Icon, type IconName } from './icons';

/** The kit's button, drawn here because the kit's own (0.50) writes amber on amber in dark mode and cuts a label after two lines, which larger text needs. `danger` (reject, remove, cancel) is red and outlined, so it never looks like the way forward beside it. */
export function Button({ title, onPress, kind = 'primary', busy = false, disabled = false }: { title: string; onPress: () => void | Promise<unknown>; kind?: 'primary' | 'accent' | 'quiet' | 'danger'; busy?: boolean; disabled?: boolean }) {
  const { c } = useTheme(); const bg = kind === 'primary' ? c.ink : kind === 'accent' ? c.accent : 'transparent', fg = kind === 'primary' ? c.onInk : kind === 'accent' ? ON_ACCENT : kind === 'danger' ? c.bad : c.ink;
  return (
    <Pressy onPress={onPress} disabled={disabled || busy} label={title}>
      <View style={{ minHeight: HIT, paddingHorizontal: space.l, paddingVertical: space.m, borderRadius: radius.outer, borderWidth: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderColor: kind === 'quiet' ? c.line : kind === 'danger' ? c.bad : bg, opacity: disabled ? 0.5 : 1 }}>
        {busy ? <ActivityIndicator color={fg} /> : <Text style={{ fontSize: type.body, fontWeight: '600', textAlign: 'center', color: fg }}>{title}</Text>}
      </View>
    </Pressy>
  );
}

/** A state or a mark beside a row ("Hot 73", "New"). It starts with a capital, as on the website. */
export function Badge({ children, kind }: { children: ReactNode; kind?: 'accent' | 'ok' | 'warn' | 'bad' }) { return <KitBadge kind={kind}>{typeof children === 'string' ? upFirst(children) : children}</KitBadge>; }

/** A day from the calendar and a time beside it, kept as "2027-01-09 14:30". */
export function DayTime({ label, value, set }: { label: string; value: string; set: (v: string) => void }) {
  const [day = '', time = ''] = value.split(' '); const join = (d: string, t: string) => set(d || t ? `${d} ${t}` : '');
  return <><DateField label={label} value={day} set={(d) => join(d, time)} /><Field label="Time, such as 14:30" value={time} onChangeText={(t) => join(day, t.trim())} keyboardType="numbers-and-punctuation" autoCorrect={false} maxLength={5} /></>;
}

/** A navy panel. What stands in it (buttons, fields, quiet text) takes the panel's colours, so it reads in light and in dark. */
export function Panel({ children, center }: { children: ReactNode; center?: boolean }) { return <ThemeProvider theme={PANEL}><PanelBox center={center}>{children}</PanelBox></ThemeProvider>; }
function PanelBox({ children, center }: { children: ReactNode; center?: boolean }) { const { c } = useTheme(); return <View style={{ backgroundColor: c.bg, borderRadius: radius.outer, padding: space.xl, gap: space.m, overflow: 'hidden', alignItems: center ? 'center' : undefined }}>{children}</View>; }

/** The space a screen keeps free at its end for the home bar. A tab has the tab bar there, so it needs none; the navigator sets it. */
export const EndPad = createContext(0);

// React Native takes 0 for the top, and under an iPhone's own bar the top is above 0: half the large title stayed hidden. The system stops at the real top.
const TOP = Platform.OS === 'ios' ? -10_000 : 0;
const ScrollTop = ({ target }: { target: RefObject<any> }) => {
  const top = useRef({ get current() { const t = target.current; return t ? { scrollToTop: () => (t.scrollTo ? t.scrollTo({ y: TOP, animated: true }) : t.scrollToOffset({ offset: TOP, animated: true })) } : null; } });
  useScrollToTop(top.current); return null;
};
/** Tapping the open tab again scrolls its page to the top. Draws nothing, and does nothing on a page outside the tabs. */
function ToTop({ target }: { target: RefObject<any> }) { return useContext(NavigationContext) ? <ScrollTop target={target} /> : null; }

type Parts = 'refreshControl' | 'onScroll' | 'onRefresh' | 'ListEmptyComponent' | 'ListFooterComponent' | 'ListHeaderComponent' | 'contentContainerStyle';
type ListProps<T> = Omit<FlatListProps<T>, Parts> & {
  actions?: PullAction[]; onAction: (id: string) => void; onRefresh: () => Promise<unknown> | void; header?: ReactNode; listRef?: RefObject<null | FlatList<T>>;
  ListEmptyComponent?: ReactElement | null; ListFooterComponent?: ReactElement | null; /** the rows keep the page's own margin and stand apart */ pad?: boolean;
};
/** Whether this page runs on under the iPhone's bar: the phone then keeps the last line clear of the home bar by itself. */
const useUnder = () => { const h = useContext(HeadCtx); return !!h && Platform.OS === 'ios'; };
/** The pull-down list, the kit's own: pull to refresh, pull further and hold for the actions. The same actions stand in the bar: what makes something new in sight, the rest in its menu. */
export function PullActionsList<T>({ actions = [], onAction, header, pad, listRef, ListEmptyComponent, ListFooterComponent, renderItem, ...list }: ListProps<T>) {
  const end = useContext(EndPad), under = useUnder(), head = useContext(HeadCtx);
  useBarActs(actions.filter((a) => a.id !== 'search').map((a) => { const make = a.id === 'new' || a.id === 'scan'; return { key: make ? 'primary' : 'page', item: { label: a.label, onPress: () => onAction(a.id), ...(a.id === 'new' ? { icon: 'plus' as const, sf: 'plus' } : {}) } }; }));
  const own = useRef<FlatList<T>>(null), target = listRef ?? own;
  const at = (x: ReactNode, top = 0) => (pad && x ? <View style={{ paddingHorizontal: space.l, paddingTop: top }}>{x}</View> : x);
  return <><ToTop target={target} /><KitList<T> keyboardShouldPersistTaps="handled" {...list} listRef={target} actions={actions} onAction={onAction} header={header ? at(header, head?.tab ? 0 : space.l) : undefined}
    renderItem={pad && renderItem ? (x) => <View style={{ paddingHorizontal: space.l }}>{renderItem(x)}</View> : renderItem} contentContainerStyle={{ paddingBottom: space.xl + (under ? 0 : end), gap: pad ? space.m : 0 }}
    ListEmptyComponent={ListEmptyComponent ? <>{at(ListEmptyComponent)}</> : undefined} ListFooterComponent={ListFooterComponent ? <>{at(ListFooterComponent)}</> : undefined} /></>;
}

export function Screen({ children, scroll = true, pad = true, onRefresh }: { children: ReactNode; scroll?: boolean; pad?: boolean; onRefresh?: () => Promise<unknown> | void }) {
  const { c } = useTheme(); const end = useContext(EndPad); const [busy, setBusy] = useState(false); const still = useRef(new Animated.Value(0)).current, list = useRef<ComponentRef<typeof ScrollView>>(null);
  const { head, under, onY } = useBarScroll(scroll);
  const pull = async () => { setBusy(true); await onRefresh?.(); setBusy(false); };
  const inner = { padding: pad ? space.l : 0, gap: space.m, paddingBottom: (pad ? space.xl : 0) + (under ? 0 : end) };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, inner]}>{children}</View>;
  const same = { refreshControl: onRefresh ? <RefreshControl refreshing={busy} onRefresh={pull} tintColor={c.text2} /> : undefined, style: { flex: 1, backgroundColor: c.bg }, keyboardShouldPersistTaps: 'handled', keyboardDismissMode: 'interactive', automaticallyAdjustKeyboardInsets: true } as const;
  if (!head) return <><ToTop target={list} /><ScrollView ref={list} {...same} contentContainerStyle={inner} contentInsetAdjustmentBehavior="never">{children}</ScrollView></>;
  // under the bar the page starts with its large title, and the bar follows it
  return <><ToTop target={list} /><GlideScroll {...{ ref: list }} {...same} shift={still} contentInsetAdjustmentBehavior="automatic" bounces={!under || !!onRefresh} scrollEventThrottle={16} onScroll={(e) => { onY(e.nativeEvent.contentOffset.y); }}>
    <ScrollOff.Provider value={true}><BarTitle /><View style={head.tab && pad ? { ...inner, paddingTop: 0 } : inner}>{children}</View></ScrollOff.Provider></GlideScroll></>;
}

// A phone shows one sheet at a time and opens the next only from inside the one on screen. A question that can come from any
// form of a page (the money code) is drawn by the open sheet when there is one, and by the page when there is none.
const Over = createContext<{ node: ReactNode; held: (d: number) => void } | null>(null);
export function OverSheets({ node, children }: { node: ReactNode; children: ReactNode }) {
  const [n, setN] = useState(0); const held = useCallback((d: number) => setN((x) => x + d), []);
  return <Over.Provider value={{ node, held }}>{children}{n === 0 ? <Over.Provider value={null}>{node}</Over.Provider> : null}</Over.Provider>;
}

/** A bottom sheet for choices, forms and confirmations: at most 85% of the screen, scrolls inside, stays above the keyboard and clear of a side inset, and is a centred panel in a wide window. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c, reduce } = useTheme(); const { height, width } = useWindowDimensions(); const inset = useSafeAreaInsets();
  const wide = width >= 768; const over = useContext(Over), held = over?.held;
  const enter = reduce ? 'fade' : 'slide'; // Reduce Motion: the sheet fades in
  usePullHold(open);
  // the keyboard makes a tall sheet shorter: the field somebody types in comes back into view
  const body = useRef<ComponentRef<typeof ScrollView>>(null), inner = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { if (!open) return; const k = Keyboard.addListener('keyboardDidShow', () => { const f = TextInput.State.currentlyFocusedInput(); if (f && inner.current) f.measureLayout(inner.current, (_x, y) => body.current?.scrollTo({ y: Math.max(0, y - HIT * 2), animated: true }), () => {}); }); return () => k.remove(); }, [open]);
  useEffect(() => { if (!open || !held) return; held(1); return () => held(-1); }, [open, held]);
  return (
    <Modal visible={open} transparent animationType={enter} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center', paddingTop: inset.top, paddingLeft: wide ? inset.left : 0, paddingRight: wide ? inset.right : 0 }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
        <View accessibilityViewIsModal style={{ width: '100%', flexShrink: 1, maxWidth: 560 + (wide ? 0 : inset.left + inset.right), paddingLeft: wide ? 0 : inset.left, paddingRight: wide ? 0 : inset.right, maxHeight: height * 0.85 - (wide ? 0 : inset.top / 2), backgroundColor: c.card, borderTopLeftRadius: radius.outer, borderTopRightRadius: radius.outer, borderBottomLeftRadius: wide ? radius.outer : 0, borderBottomRightRadius: wide ? radius.outer : 0 }}>
          {wide ? null : <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, marginTop: space.s }} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingLeft: space.l, paddingRight: space.s, paddingTop: space.s }}>
            <View style={{ flex: 1 }}><H2>{title}</H2></View>
            <Pressy label="Close" onPress={onClose}><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={20} color={c.text2} /></View></Pressy>
          </View>
          <ScrollView ref={body} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled"><View ref={inner} collapsable={false} style={{ padding: space.l, paddingTop: space.s, gap: space.m, paddingBottom: space.l + (wide ? 0 : inset.bottom) }}><Over.Provider value={null}>{children}</Over.Provider></View></ScrollView>
        </View>
      </KeyboardAvoidingView>
      {open && over ? <Over.Provider value={null}>{over.node}</Over.Provider> : null}
    </Modal>
  );
}

/** A row in a list: an optional icon, title, detail and trailing text. A row that opens something ends in a chevron. */
export function Row({ title, detail, trailing, onPress, icon, last }: { title: string; detail?: string; trailing?: string; onPress?: () => void; icon?: IconName; last?: boolean }) {
  const { c } = useTheme();
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT, paddingVertical: space.s + 2, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
      {icon ? <View style={{ width: 34, height: 34, borderRadius: 9, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={18} color={c.ink} /></View> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: type.body, fontWeight: icon ? '500' : '600' }}>{title}</Text>
        {detail ? <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 18 }}>{detail}</Text> : null}
      </View>
      {trailing ? <Text style={{ color: c.text2, fontSize: type.small, maxWidth: '45%', textAlign: 'right' }}>{trailing}</Text> : null}
      {onPress ? <Icon name="right" size={18} color={c.text2} /> : null}
    </View>
  );
  return onPress ? <Pressy onPress={onPress} role="link" label={[title, trailing].filter(Boolean).join(', ')}>{body}</Pressy> : body;
}

export type GroupItem = { title: string; icon?: IconName; detail?: string; trailing?: string; onPress: () => void };
/** An inset group of rows under a small heading, like the phone's own Settings. */
export function Group({ title, items }: { title?: string; items: GroupItem[] }) {
  const { c } = useTheme();
  if (!items.length) return null;
  return (
    <View style={{ gap: space.s }}>
      {title ? <Text accessibilityRole="header" style={{ color: c.text2, fontSize: type.small, fontWeight: '600', paddingHorizontal: space.xs }}>{title}</Text> : null}
      <View style={{ backgroundColor: c.card, borderRadius: radius.outer, borderWidth: 1, borderColor: c.line, paddingHorizontal: space.l }}>
        {items.map((i, n) => <Row key={i.title} {...i} last={n === items.length - 1} />)}
      </View>
    </View>
  );
}

/** A short choice of two to four views, as the phone's own segmented control. */
export function Segments({ items, value, onPick }: { items: Array<{ id: string; label: string }>; value: string; onPick: (id: string) => void }) {
  const { c, dark } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: c.surface, borderRadius: 12, padding: 3 }}>
      {items.map((i) => { const on = i.id === value; return (
        <View key={i.id} style={{ flex: 1 }}><Pressy role="tab" label={i.label} onPress={() => onPick(i.id)}>
          <View accessibilityState={{ selected: on }} style={{ minHeight: HIT, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xs, backgroundColor: on ? (dark ? SEGMENT_DARK : c.card) : 'transparent' }}>
            <Text style={{ color: on ? c.text : c.text2, fontSize: type.small, fontWeight: on ? '700' : '500', textAlign: 'center' }}>{i.label}</Text></View></Pressy></View>); })}
    </View>
  );
}

/** A card. A row that ends a run of rows inside it draws no line under itself. */
export function Card({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  const all = Children.toArray(children);
  return <KitCard onPress={onPress}>{all.map((x, i) => (isRow(x) && !isRow(all[i + 1]) ? cloneElement(x, { last: true }) : x))}</KitCard>;
}
const isRow = (x: ReactNode): x is ReactElement<{ last?: boolean }> => isValidElement(x) && x.type === Row;

/** Facts as the phone shows them: the name on the left and the value on the right, or below the name when it is long. */
export function Details({ rows }: { rows: Array<[string, string | null | undefined | false]> }) {
  const { c } = useTheme(); const large = useWindowDimensions().fontScale > 1.2; // large text: the value goes under its label, so no word breaks
  const shown = rows.filter((r): r is [string, string] => typeof r[1] === 'string' && r[1] !== '');
  return (
    <View>
      {shown.map(([k, v], i) => { const side = !large && v.length <= 24 && k.length <= 24; return (
        <View key={k} style={{ flexDirection: side ? 'row' : 'column', justifyContent: 'space-between', gap: side ? space.m : 2, paddingVertical: space.s, borderBottomWidth: i === shown.length - 1 ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
          <Text style={{ color: c.text2, fontSize: type.small + 1, flexShrink: side ? 0 : 1 }}>{k}</Text><Text selectable style={{ color: c.text, fontSize: type.small + 2, textAlign: side ? 'right' : 'left', flexShrink: 1 }}>{v}</Text>
        </View>); })}
    </View>
  );
}

/** Filters and short choices as pills. Each one is a full 44 point target. */
export function Chips({ items, value, onPick }: { items: Array<{ id: string; label: string; n?: number }>; value: string; onPick: (id: string) => void }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.s }}>
      {items.map((i) => { const on = i.id === value; return (
        <Pressy key={i.id} role="tab" label={i.n !== undefined ? `${i.label}, ${i.n}` : i.label} onPress={() => onPick(i.id)}>
          <View accessibilityState={{ selected: on }} style={{ minHeight: 34, minWidth: HIT, paddingHorizontal: space.m, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card }}>
            <Text style={{ color: on ? c.onInk : c.text, fontSize: type.small, fontWeight: '600' }}>{i.label}{i.n !== undefined ? ` ${i.n}` : ''}</Text>
          </View>
        </Pressy>); })}
    </View>
  );
}

/** The search of a page's own list: in the bar at the top, or here where the page has no bar of its own. */
export function ListSearch(p: { label: string; value: string; onChange: (v: string) => void }) { return <BarSearch {...p} plain={<SearchBox {...p} />} />; }

/** The search field of a list: always in view, with a clear button. */
export function SearchBox({ label, value, onChange, onSubmit, autoFocus }: { label: string; value: string; onChange: (v: string) => void; onSubmit?: () => void; autoFocus?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: HIT, borderRadius: 12, backgroundColor: c.surface, paddingLeft: space.m }}>
      <Icon name="search" size={18} color={c.text2} />
      <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.text2} value={value} onChangeText={onChange} onSubmitEditing={onSubmit} autoFocus={autoFocus} maxLength={80} autoCorrect={false} autoCapitalize="none" returnKeyType="search" style={{ flex: 1, minWidth: 0, minHeight: HIT, fontSize: type.input, color: c.text }} />
      {value ? <Pressy label="Clear the search" onPress={() => onChange('')}><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={16} color={c.text2} /></View></Pressy> : <View style={{ width: space.s }} />}
    </View>
  );
}

/** A line that opens and closes the text under it. */
export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme(); const [on, setOn] = useState(false);
  return (
    <View>
      <Pressy label={on ? `${title}, open` : title} onPress={() => setOn(!on)}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT }}>
        <Text style={{ flex: 1, color: c.text, fontSize: type.small + 2, fontWeight: '600' }}>{title}</Text><View style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}><Icon name="down" size={18} color={c.text2} /></View></View></Pressy>
      {on ? <View style={{ gap: space.s, paddingBottom: space.s }}>{children}</View> : null}
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  const { c } = useTheme();
  return <View style={{ paddingVertical: space.xxl, paddingHorizontal: space.l, gap: space.s, alignItems: 'center' }}><Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h2, fontWeight: '600', textAlign: 'center' }}>{title}</Text>{body ? <Text style={{ color: c.text2, fontSize: type.body, lineHeight: 22, textAlign: 'center' }}>{body}</Text> : null}</View>;
}

/** Why a page is not there, in plain words. Trying again is offered only when it can help. */
export function Trouble({ text, code, retry }: { text: string; code?: string; retry?: () => void }) {
  const no = code === 'refused' || code === 'not_found';
  return <View style={{ gap: space.m }}><Empty title={code === 'offline' ? 'You are offline' : no ? 'Not available' : 'This did not load'} body={text} />{retry && !no ? <Button title="Try again" onPress={retry} /> : null}</View>;
}

/** A picture with a quiet place while it loads (`uri` null), and words when it cannot or when there is none yet (`uri` empty). With `onFail`
 *  the caller says it, once for a row of pictures. `whole` never cuts an edge off: an ID, a label or a screenshot takes the shape of the picture itself. */
export function Photo({ uri, alt, ratio = 4 / 3, whole, failed, onFail }: { uri: string | null; alt: string; ratio?: number; whole?: boolean; failed?: boolean; onFail?: () => void }) {
  const { c } = useTheme(); const [bad, setBad] = useState(false); const [own, setOwn] = useState(0);
  if (uri === '') return <View style={{ aspectRatio: 2, backgroundColor: c.surface, borderRadius: radius.inner, alignItems: 'center', justifyContent: 'center', padding: space.m }}><Text accessibilityLabel={`${alt}: no photo yet`} style={{ color: c.text2, fontSize: type.body }}>No photo yet</Text></View>;
  if (failed || bad) return onFail ? null : <P quiet>{`${alt}: the picture could not be loaded.`}</P>;
  return <View style={{ aspectRatio: own || ratio, backgroundColor: c.surface, borderRadius: radius.inner, overflow: 'hidden' }}>{uri ? <Image source={{ uri }} accessibilityLabel={alt} onLoad={whole ? (e) => { const { width, height } = e.nativeEvent.source; if (width && height) setOwn(Math.max(width / height, 0.5)); } : undefined} onError={() => { setBad(true); onFail?.(); }} style={{ flex: 1 }} resizeMode={whole ? 'contain' : 'cover'} /> : null}</View>;
}

/** One choice from a list. Up to four short choices are pills; more open in a sheet, with a search field when the list is long. */
export function Pick({ label, value, options, onChange }: { label: string; value: string; options: Array<{ value: string; label: string }>; onChange: (v: string) => void }) {
  const { c } = useTheme(); const [open, setOpen] = useState(false); const [find, setFind] = useState('');
  const cur = options.find((o) => o.value === value); const pills = options.length <= 4 && options.every((o) => o.label.length <= 28);
  const shown = fit(options, find, (o) => o.label);
  return (
    <View style={{ gap: pills ? 0 : space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{label}</Text>
      {pills ? <Chips items={options.map((o) => ({ id: o.value, label: o.label }))} value={value} onPick={onChange} /> : <>
        <Pressy onPress={() => { setFind(''); setOpen(true); }} label={`${label}: ${cur?.label ?? 'choose'}`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: HIT, paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}><Text style={{ flex: 1, color: cur ? c.text : c.text2, fontSize: type.input }}>{cur?.label ?? 'Choose'}</Text><Icon name="down" size={18} color={c.text2} /></View>
        </Pressy>
        <Sheet open={open} onClose={() => setOpen(false)} title={label}>
          {options.length > 5 ? <SearchBox label="Search" value={find} onChange={setFind} /> : null}
          <View>{shown.map((o, i) => <Pressy key={o.value} label={o.value === value ? `${o.label}, chosen` : o.label} onPress={() => { onChange(o.value); setOpen(false); }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48, borderBottomWidth: i === shown.length - 1 ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}><Text style={{ flex: 1, color: c.text, fontSize: type.body }}>{o.label}</Text>{o.value === value ? <Icon name="tick" size={18} color={c.ink} /> : null}</View></Pressy>)}</View>
          {shown.length ? null : <P quiet>Nothing matches. Try fewer letters.</P>}
        </Sheet></>}
    </View>
  );
}

/** A short answer over the bottom of the page ("Saved."), so it is seen wherever the list stands. It leaves by itself. */
export function Toast({ text, clear }: { text: string | null; clear: () => void }) {
  const f = useRef(clear); f.current = clear;
  useEffect(() => { if (!text) return; const t = setTimeout(() => f.current(), 4000); return () => clearTimeout(t); }, [text]);
  return text ? <ThemeProvider theme={PANEL}><ToastBox text={text} /></ThemeProvider> : null;
}
function ToastBox({ text }: { text: string }) {
  const { c } = useTheme();
  return <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', left: space.l, right: space.l, bottom: space.l, alignItems: 'center' }}><View style={{ backgroundColor: c.bg, borderColor: c.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.inner, paddingVertical: space.m, paddingHorizontal: space.l, maxWidth: 480 }}><Text style={{ color: c.text, fontSize: type.body }}>{text}</Text></View></View>;
}
