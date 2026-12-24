// The app's one component set. Most pieces come from the kit (REQ-094). Four are drawn here because they decide whether the app
// feels native: Screen (clear of the notch, the home bar and the keyboard), Sheet (scrolls, and rises with the keyboard), Row (icon and
// chevron) and Group (an inset list, as in the phone's own Settings). Screens import only this file.
import { createContext, useContext, useRef, type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { H2, Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { PullActionsList as KitList } from '@almash/kit/native-app/PullActions';
import { Icon, type IconName } from './icons';

export { Badge, Button, Card, Empty, Field, H1, H2, Note, P, Photo, Pressy, Reveal, Skeleton, success } from '@almash/kit/native-app/ui';
export { ThemeProvider, useTheme } from '@almash/kit/native-app/theme';
export { Icon, type IconName } from './icons';

/** The space a screen keeps free at its end for the home bar. A tab has the tab bar there, so it needs none; the navigator sets it. */
export const EndPad = createContext(0);

type ListProps<T> = ComponentProps<typeof KitList<T>>;
/** The kit's pull-down list. The kit keeps the callbacks of its first drawing, so a pull after a filter change would reload the old filter:
 *  these always run the newest ones, and the list starts afresh when its actions change. */
export function PullActionsList<T>(p: ListProps<T>) {
  const now = useRef(p); now.current = p; const end = useContext(EndPad);
  return <KitList<T> key={(p.actions ?? []).map((a) => a.id).join()} keyboardShouldPersistTaps="handled" {...p} contentContainerStyle={[{ paddingBottom: space.xl + end }, p.contentContainerStyle]}
    onAction={(id) => now.current.onAction(id)} onRefresh={() => now.current.onRefresh()} onSearch={() => now.current.onSearch?.()} />;
}

export function Screen({ children, scroll = true, pad = true }: { children: ReactNode; scroll?: boolean; pad?: boolean }) {
  const { c } = useTheme(); const end = useContext(EndPad);
  const inner = { padding: pad ? space.l : 0, gap: space.m, paddingBottom: (pad ? space.xl : 0) + end };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, inner]}>{children}</View>;
  return <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={inner} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentInsetAdjustmentBehavior="never">{children}</ScrollView>;
}

/** A bottom sheet for choices, forms and confirmations: at most 85% of the screen, scrolls inside, stays above the keyboard, and is a centred panel on a tablet. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c, reduce } = useTheme(); const { height, width } = useWindowDimensions(); const inset = useSafeAreaInsets();
  const wide = width >= 768;
  return (
    <Modal visible={open} transparent animationType={reduce ? 'fade' : 'slide'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 560, maxHeight: height * 0.85 - (wide ? 0 : inset.top / 2), backgroundColor: c.card, borderTopLeftRadius: radius.outer, borderTopRightRadius: radius.outer, borderBottomLeftRadius: wide ? radius.outer : 0, borderBottomRightRadius: wide ? radius.outer : 0 }}>
          {wide ? null : <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, marginTop: space.s }} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingLeft: space.l, paddingRight: space.s, paddingTop: space.s }}>
            <View style={{ flex: 1 }}><H2>{title}</H2></View>
            <Pressy label="Close" onPress={onClose}><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={20} color={c.text2} /></View></Pressy>
          </View>
          <ScrollView style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, paddingTop: space.s, gap: space.m, paddingBottom: space.l + (wide ? 0 : inset.bottom) }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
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
          <View accessibilityState={{ selected: on }} style={{ minHeight: HIT, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xs, backgroundColor: on ? (dark ? '#24395A' : c.card) : 'transparent' }}>
            <Text style={{ color: on ? c.text : c.text2, fontSize: 14, fontWeight: on ? '700' : '500', textAlign: 'center' }}>{i.label}</Text></View></Pressy></View>); })}
    </View>
  );
}
