import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { TINT, type } from '../../theme';
import { useTheme } from '../../ui';

// The home hero's picture, drawn natively like the site's: a phone with the three steps lighting one after another, the device name
// turning through what we buy, and two rings pulsing behind it. Decorative. Under reduced motion it stands still.
const STEPS = ['Get a quote', 'Mail it or drop it off', 'Get paid'];
const DEVICES = ['iPhone', 'Android phone', 'iPad', 'MacBook'];

// The BuyBack mark above the heading, the same paths as the site's HeroMark (public/icon.svg): the amber arrow traces its circle, then the
// arrowhead and the white B fill in. Under reduced motion it shows at once.
const ARC = 'M90 30a60 60 0 1 1-56.4 39.5', HEAD = 'M17 58l20-4 7 21z';
const B = 'M70 58h25c13 0 21 6.5 21 16.5 0 6.5-3.5 11-9 13 7 1.8 11.5 7 11.5 14.5 0 11-8.5 18-22.5 18H70zm14 12v13h9c5 0 8-2.4 8-6.5S98 70 93 70zm0 24v14h10.5c5.5 0 8.5-2.6 8.5-7s-3-7-8.5-7z';
const ARC_LEN = 310, B_LEN = 420;
const APath = Animated.createAnimatedComponent(Path);

export function HeroMark() {
  const { c, reduce } = useTheme();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    const a = Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }); a.start();
    return () => a.stop();
  }, [reduce, v]);
  const arcOff = v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [ARC_LEN, 0, 0] });
  const bOff = v.interpolate({ inputRange: [0, 0.3, 0.8, 1], outputRange: [B_LEN, B_LEN, 0, 0] });
  const fill = v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, 1] });
  const bOut = v.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] });
  const dash = (len: number) => ({ strokeDasharray: [len, len] });
  return (
    <View accessibilityRole="image" accessibilityLabel="BuyBack Program" style={{ width: 64, height: 64 }}>
      <Svg viewBox="0 0 180 180" width={64} height={64}>
        <APath d={ARC} fill="none" stroke={c.accent} strokeWidth={15} strokeLinecap="round" {...dash(ARC_LEN)} strokeDashoffset={arcOff} />
        <APath d={HEAD} fill={c.accent} stroke={c.accent} strokeWidth={6} strokeLinejoin="round" fillOpacity={fill} strokeOpacity={fill} />
        <APath d={B} fill={c.text} fillOpacity={fill} />
        <APath d={B} fill="none" stroke={c.text} strokeWidth={3} {...dash(B_LEN)} strokeDashoffset={bOff} strokeOpacity={bOut} />
      </Svg>
    </View>
  );
}

export function HeroDevices() {
  const { c, reduce } = useTheme();
  const [k, setK] = useState(0);
  const fade = useRef(new Animated.Value(1)).current; const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => { Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => { setK((x) => x + 1); Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }).start(); }); }, 2400);
    const a = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 2800, useNativeDriver: true })); a.start();
    return () => { clearInterval(t); a.stop(); };
  }, [reduce, fade, ring]);
  const on = k % STEPS.length;
  const r = (scale: [number, number], op: number) => ({ position: 'absolute' as const, width: 220, height: 220, borderRadius: 110, borderWidth: 1, borderColor: c.accent, opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [op, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: scale }) }] });
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ height: 300, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={r([0.9, 1.25], 0.5)} /><Animated.View style={r([0.7, 1.05], 0.3)} />
      <View style={{ width: 200, height: 280, borderRadius: 28, borderWidth: 2, borderColor: c.accent, backgroundColor: c.card, padding: 16, alignItems: 'center', gap: 8 }}>
        <View style={{ width: 54, height: 6, borderRadius: 3, backgroundColor: c.line }} />
        <Text allowFontScaling={false} style={{ color: c.text2, fontSize: type.small, marginTop: 8 }}>We buy your</Text>
        <Animated.Text allowFontScaling={false} style={{ color: c.accent, fontSize: type.h2, fontWeight: '700', opacity: fade }}>{DEVICES[k % DEVICES.length]}</Animated.Text>
        <View style={{ gap: 10, marginTop: 10, alignSelf: 'stretch' }}>
          {STEPS.map((s, i) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, opacity: i === on ? 1 : 0.45 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i === on ? c.accent : c.text2 }} />
              <Text allowFontScaling={false} style={{ flex: 1, color: c.text, fontSize: type.small }}>{s}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 'auto', alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: c.line }}><View style={{ width: `${((on + 1) / STEPS.length) * 100}%`, height: 4, borderRadius: 2, backgroundColor: c.accent }} /></View>
      </View>
    </View>
  );
}
