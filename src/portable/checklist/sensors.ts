// Which self-tests the browser on this phone can run by itself, and which it must ask the person to confirm.
// iOS Safari has no vibration, battery, NFC, torch or ambient light API, and asks before giving motion data; every
// test then falls back to a plain question, so no phone is stuck and nothing is marked as passed by a missing API.
export interface Env {
  navigator?: { vibrate?: unknown; getBattery?: unknown; geolocation?: unknown; mediaDevices?: { getUserMedia?: unknown; enumerateDevices?: unknown }; maxTouchPoints?: number; bluetooth?: unknown; connection?: unknown; onLine?: boolean };
  DeviceMotionEvent?: { requestPermission?: unknown } | unknown;
  DeviceOrientationEvent?: { requestPermission?: unknown } | unknown;
  NDEFReader?: unknown; AmbientLightSensor?: unknown; MediaRecorder?: unknown; AudioContext?: unknown; webkitAudioContext?: unknown; ontouchstart?: unknown;
}
export type Mode = 'auto' | 'ask';
export interface Caps { touch: Mode; vibration: Mode; charging: Mode; nfc: Mode; motion: Mode; motionNeedsTap: boolean; compass: Mode; gps: Mode; camera: Mode; mic: Mode; record: Mode; tone: Mode; light: Mode; network: Mode; bluetooth: Mode }
const fn = (v: unknown) => typeof v === 'function';
const has = (v: unknown) => v !== undefined && v !== null;

export function caps(w: Env): Caps {
  const n = w.navigator ?? {};
  const media = fn(n.mediaDevices?.getUserMedia);
  return {
    touch: (n.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in w ? 'auto' : 'ask',
    vibration: fn(n.vibrate) ? 'auto' : 'ask',
    charging: fn(n.getBattery) ? 'auto' : 'ask',
    nfc: has(w.NDEFReader) ? 'auto' : 'ask',
    motion: has(w.DeviceMotionEvent) ? 'auto' : 'ask',
    motionNeedsTap: has(w.DeviceMotionEvent) && fn((w.DeviceMotionEvent as { requestPermission?: unknown }).requestPermission),
    compass: has(w.DeviceOrientationEvent) ? 'auto' : 'ask',
    gps: has(n.geolocation) ? 'auto' : 'ask',
    camera: media ? 'auto' : 'ask',
    mic: media && (has(w.AudioContext) || has(w.webkitAudioContext)) ? 'auto' : 'ask',
    record: media && has(w.MediaRecorder) ? 'auto' : 'ask',
    tone: has(w.AudioContext) || has(w.webkitAudioContext) ? 'auto' : 'ask',
    light: has(w.AmbientLightSensor) ? 'auto' : 'ask',
    network: has(n.connection) ? 'auto' : 'ask',
    bluetooth: has(n.bluetooth) ? 'auto' : 'ask'
  };
}

/** Root mean square of sound samples around 128 (an analyser's byte data): how loud the microphone heard. */
export function loudness(samples: ArrayLike<number>): number {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) { const v = (samples[i]! - 128) / 128; sum += v * v; }
  return Math.sqrt(sum / samples.length);
}
/** A camera frame is a real picture when it is neither black nor one flat colour. */
export function frameAlive(rgba: ArrayLike<number>): boolean {
  let min = 255, max = 0, sum = 0, n = 0;
  for (let i = 0; i + 2 < rgba.length; i += 16) { const l = (rgba[i]! + rgba[i + 1]! + rgba[i + 2]!) / 3; if (l < min) min = l; if (l > max) max = l; sum += l; n++; }
  return n > 0 && sum / n > 8 && max - min > 6;
}
/** The smallest turn between two compass headings, in degrees. */
export const turn = (a: number, b: number): number => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** A back camera lens by its label: iOS and Android name the wide, ultra wide and telephoto lenses. */
export function lensName(label: string, i: number): string {
  const l = label.toLowerCase();
  if (/ultra/.test(l)) return 'Ultra wide lens';
  if (/tele|zoom/.test(l)) return 'Telephoto lens';
  if (/macro/.test(l)) return 'Macro lens';
  if (/wide|back camera$|camera 0|main/.test(l)) return 'Main lens';
  return `Back lens ${i + 1}`;
}
