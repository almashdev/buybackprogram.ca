import { useEffect, useRef, useState } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, P, useTheme } from '../ui';
import { space, type } from '../theme';

// The checks the phone runs by itself in the seller's test: touch, several fingers, the colours and vibration.
type Done = (r: { outcome: 'pass' | 'fail' }) => void;
const COLS = 6, ROWS = 10, N = COLS * ROWS;

/** Drag a finger over every square of the whole screen. After 12 seconds the squares that stay grey can be reported. */
export function TouchGrid({ done }: { done: Done }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false); const [hit, setHit] = useState<ReadonlySet<number>>(new Set()); const [stuck, setStuck] = useState(false); const size = useRef({ w: 1, h: 1 }); const inset = useSafeAreaInsets();
  const mark = (x: number, y: number) => { const col = Math.floor((x / size.current.w) * COLS), r = Math.floor((y / size.current.h) * ROWS); if (col < 0 || r < 0 || col >= COLS || r >= ROWS) return; setHit((h) => (h.has(r * COLS + col) ? h : new Set(h).add(r * COLS + col))); };
  const pan = useRef(PanResponder.create({ onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderGrant: (_e, g) => mark(g.x0, g.y0), onPanResponderMove: (_e, g) => mark(g.moveX, g.moveY) })).current;
  useEffect(() => { if (!open) return; const t = setTimeout(() => setStuck(true), 12_000); return () => clearTimeout(t); }, [open]);
  useEffect(() => { if (open && hit.size === N) { setOpen(false); done({ outcome: 'pass' }); } }, [open, hit, done]);
  return (
    <>
      <Button title="Start the touch test" onPress={() => { setHit(new Set()); setStuck(false); setOpen(true); }} />
      <Modal visible={open} animationType="none" supportedOrientations={['portrait', 'landscape']} statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <View {...pan.panHandlers} accessibilityLabel="Touch test" onLayout={(e) => { size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }} style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.bg }}>
          {Array.from({ length: N }, (_, i) => <View key={i} pointerEvents="none" style={{ width: `${100 / COLS}%`, height: `${100 / ROWS}%`, backgroundColor: hit.has(i) ? c.accent : c.surface, borderWidth: 1, borderColor: c.bg }} />)}
        </View>
        {stuck ? <View style={{ position: 'absolute', left: space.l + inset.left, right: space.l + inset.right, bottom: space.l + inset.bottom }}><Button title={`${N - hit.size} squares will not fill`} onPress={() => { setOpen(false); done({ outcome: 'fail' }); }} /></View> : null}
      </Modal>
    </>
  );
}

export function MultiTouch({ done }: { done: Done }) {
  const { c } = useTheme();
  const [max, setMax] = useState(0);
  useEffect(() => { if (max >= 5) done({ outcome: 'pass' }); }, [max, done]);
  const on = (e: { nativeEvent: { touches: ArrayLike<unknown> } }) => { const n = e.nativeEvent.touches.length; setMax((m) => Math.max(m, n)); };
  return (
    <>
      <View onStartShouldSetResponder={() => true} onTouchStart={on} onTouchMove={on} accessibilityLabel={`${max} fingers felt`} style={{ height: 220, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: c.text2, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: type.display, fontWeight: '700', color: c.text }}>{max}</Text></View>
      <Button kind="quiet" title={`It will not count past ${max}`} onPress={() => done({ outcome: 'fail' })} />
    </>
  );
}

/** Fill the screen with one colour after another; the question comes after the last one. */
export function Colours({ greys, seen }: { greys?: boolean; seen: () => void }) {
  // style-allow: the test itself is these exact colours
  const list = greys ? ['#808080', '#ffffff'] : ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000']; const [i, setI] = useState(-1);
  const next = () => { if (i + 1 >= list.length) { setI(-1); seen(); } else setI(i + 1); };
  return (
    <>
      <P quiet>Turn the brightness up. Tap the screen to move to the next colour.</P>
      <Button title="Show the colours" onPress={() => setI(0)} />
      <Modal visible={i >= 0} animationType="none" supportedOrientations={['portrait', 'landscape']} statusBarTranslucent onRequestClose={next}><Pressable accessibilityRole="button" accessibilityLabel="Next colour" onPress={next} style={[StyleSheet.absoluteFill, { backgroundColor: list[Math.max(i, 0)] }]} /></Modal>
    </>
  );
}

export function Buzz({ felt }: { felt: () => void }) { return <Button title="Vibrate the phone" onPress={() => { Vibration.vibrate(800); felt(); }} />; }
