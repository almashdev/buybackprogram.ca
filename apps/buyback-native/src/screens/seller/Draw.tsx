import { View } from 'react-native';

/** A QR code from its modules ("1" dark, "0" light), drawn with plain views: one view per run of dark modules. */
export function Qr({ rows, size = 180 }: { rows: string[]; size?: number }) {
  const n = rows.length; if (!n) return null;
  const cell = Math.max(1, Math.floor(size / (n + 2))), px = cell * (n + 2);
  return (
    // style-allow: a scanner needs black on white, in dark mode too
    <View accessibilityRole="image" accessibilityLabel="QR code that opens the phone test" style={{ width: px, height: px, backgroundColor: '#FFFFFF', borderRadius: 8, padding: cell }}>
      {rows.map((r, y) => {
        const runs: Array<[number, number]> = []; let x = 0;
        while (x < r.length) { if (r[x] === '1') { let e = x; while (e < r.length && r[e] === '1') e++; runs.push([x, e - x]); x = e; } else x++; }
        // style-allow: a scanner needs black on white, in dark mode too
        return <View key={y} style={{ height: cell, flexDirection: 'row' }}>{runs.map(([s, w]) => <View key={s} style={{ position: 'absolute', left: s * cell, width: w * cell, height: cell, backgroundColor: '#000000' }} />)}</View>;
      })}
    </View>
  );
}

/** The Code 39 bars of the sale code, as the site's packing slip draws them (bars always dark on white so a scanner reads them). */
export function Bars({ code, width, bars, height = 80 }: { code: string; width: number; bars: Array<[number, number]>; height?: number }) {
  return (
    // style-allow: a scanner needs black on white, in dark mode too
    <View accessibilityRole="image" accessibilityLabel={`Barcode for ${code}`} style={{ height, backgroundColor: '#FFFFFF', borderRadius: 6, overflow: 'hidden' }}>
      {/* style-allow: a scanner needs black on white, in dark mode too */}
      {bars.map(([x, w]) => <View key={x} style={{ position: 'absolute', top: 0, bottom: 0, left: `${(x / width) * 100}%`, width: `${(w / width) * 100}%`, backgroundColor: '#000000' }} />)}
    </View>
  );
}
