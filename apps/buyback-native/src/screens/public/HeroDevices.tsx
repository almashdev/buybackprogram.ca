import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { BRAND } from '../../theme';
import { useTheme } from '../../ui';

// The home hero's picture, drawn natively like the site's: a phone with the three steps lighting one after another, the device name
// turning through what we buy, and two rings pulsing behind it. Decorative. Under reduced motion it stands still.
const STEPS = ['Get a quote', 'Mail it or drop it off', 'Get paid'];
const DEVICES = ['iPhone', 'Android phone', 'iPad', 'MacBook'];
const N = BRAND.light.ink, AMBER = BRAND.light.accent;

export function HeroMark() {
  const { reduce } = useTheme();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.timing(v, { toValue: 1, duration: 900, useNativeDriver: true }).start(); }, [reduce, v]);
  return (
    <Animated.View accessibilityRole="image" accessibilityLabel="BuyBack Program" style={{ width: 64, height: 64, opacity: v, transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-120deg', '0deg'] }) }] }}>
      <View style={{ flex: 1, borderRadius: 32, borderWidth: 5, borderColor: AMBER, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#FFFFFF', fontSize: 28, fontWeight: '800' }}>B</Text>
      </View>
    </Animated.View>
  );
}

export function HeroDevices() {
  const { reduce } = useTheme();
  const [k, setK] = useState(0);
  const fade = useRef(new Animated.Value(1)).current; const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => { Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => { setK((x) => x + 1); Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }).start(); }); }, 2400);
    const a = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 2800, useNativeDriver: true })); a.start();
    return () => { clearInterval(t); a.stop(); };
  }, [reduce, fade, ring]);
  const on = k % STEPS.length;
  const r = (scale: [number, number], op: number) => ({ position: 'absolute' as const, width: 220, height: 220, borderRadius: 110, borderWidth: 1, borderColor: AMBER, opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [op, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: scale }) }] });
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ height: 300, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={r([0.9, 1.25], 0.5)} /><Animated.View style={r([0.7, 1.05], 0.3)} />
      <View style={{ width: 170, height: 270, borderRadius: 28, borderWidth: 2, borderColor: 'rgba(245,158,11,0.5)', backgroundColor: 'rgba(255,255,255,0.08)', padding: 16, alignItems: 'center', gap: 8 }}>
        <View style={{ width: 54, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)' }} />
        <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12, marginTop: 8 }}>We buy your</Text>
        <Animated.Text style={{ color: AMBER, fontSize: 20, fontWeight: '700', opacity: fade }}>{DEVICES[k % DEVICES.length]}</Animated.Text>
        <View style={{ gap: 10, marginTop: 10, alignSelf: 'stretch' }}>
          {STEPS.map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: i === on ? 1 : 0.45 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i === on ? AMBER : 'rgba(255,255,255,0.4)' }} />
              <Text style={{ color: '#FFFFFF', fontSize: 12 }}>{s}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 'auto', alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.15)' }}><View style={{ width: `${((on + 1) / STEPS.length) * 100}%`, height: 4, borderRadius: 2, backgroundColor: AMBER }} /></View>
      </View>
    </View>
  );
}
export const NAVY = N;
