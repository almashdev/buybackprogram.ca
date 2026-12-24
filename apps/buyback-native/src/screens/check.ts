import type { Item, StaffResult } from '../api';

// The rules of the device checks, without a screen, so they are unit tested. The database holds the same rules (0056).

/** What a staff answer still needs before the checklist can finish; null when it is complete. */
export function needOf(i: Item, r: StaffResult | undefined, seller?: string): string | null {
  if (!r) return 'an answer';
  const judged = r.outcome === 'pass' || r.outcome === 'fail', docs = r.doc_ids?.length ?? 0;
  if (i.photo === 'always' && judged && !docs) return 'its photo';
  if (i.photo === 'on_fail' && r.outcome === 'fail' && !docs) return 'a photo of the problem';
  if (i.scale && r.outcome === 'fail' && !r.scale_shown) return 'a ruler or coin in the photo for scale';
  if (differs(r, seller) && !r.retested) return "a second test (the seller's own test said otherwise)";
  return null;
}
/** The seller's own test and ours gave opposite answers. */
export const differs = (r: StaffResult | undefined, seller?: string): boolean => (r?.outcome === 'pass' || r?.outcome === 'fail') && (seller === 'pass' || seller === 'fail') && r.outcome !== seller;

/** The place of the next check that is not complete, looking on from `from` and then from the start; items.length when all are. */
export function nextOpen(n: number, open: (k: number) => boolean, from: number): number {
  for (let k = from; k < n; k++) if (open(k)) return k;
  for (let k = 0; k < from && k < n; k++) if (open(k)) return k;
  return n;
}

export const WORD: Record<string, string> = { pass: 'Passed', fail: 'Failed', skipped: 'Skipped', unsupported: 'Could not run', review: 'We will read it', na: 'Not on this phone' };

// "Yes" always means the part works. The words are the website's.
const ASK: Record<string, { q: string; how?: string }> = {
  brightness: { q: 'Does the screen go from dim to full brightness, and dim by itself when you cover the top of the phone?' },
  speaker: { q: 'Is the sound loud and clear from the bottom speaker?', how: 'Play any song or video with the volume up.' },
  earpiece: { q: 'Is the voice clear in the earpiece, at your ear?' },
  mic: { q: 'Does a voice memo you record play back clearly?', how: 'Record a few words in a voice memo app, then play it.' },
  video: { q: 'Does a video you record play back with a clear picture and clear sound?', how: 'Record a few seconds in the Camera app while you talk, then play it.' },
  camera_back: { q: 'Is the picture sharp on every back lens, near and far?', how: 'Open the Camera app. Try each zoom button (0.5x, 1x, 2x and up), near and far.' },
  camera_front: { q: 'Is the front camera picture sharp?', how: 'Open the Camera app and switch to the front camera.' },
  flash: { q: 'Does the flashlight light?', how: 'Turn the flashlight on from the quick settings or Control Centre.' },
  motion: { q: 'Does the screen turn when you turn the phone on its side?', how: 'Switch off the rotation lock, open any photo and turn the phone.' },
  compass: { q: 'Does the compass needle turn when you turn the phone?', how: 'Open the Compass app, or Maps, lay the phone flat and turn it.' },
  proximity: { q: 'Does the screen turn off when the top of the phone is covered during a call, and come back after?' },
  gps: { q: 'Does a maps app show the blue dot where you are?', how: 'Open any maps app.' },
  wifi: { q: 'Does a web page open over Wi-Fi?', how: 'Check that the Wi-Fi symbol shows, then open any web page.' },
  mobile_data: { q: 'Does a web page open over mobile data?', how: 'Turn Wi-Fi off, open any web page, then turn Wi-Fi on again.' },
  bluetooth: { q: 'Does Bluetooth switch on and list a device nearby?' },
  nfc: { q: 'Is NFC listed in Settings, and does it switch on?', how: 'Settings, Connections (or Connected devices), NFC.' },
  charging: { q: 'Does the charging symbol appear when you plug the charger in?', how: 'Plug the charger in and watch the battery symbol.' }
};
/** The question behind one of the seller's checks, and how to try it. */
export const askFor = (i: Pick<Item, 'widget' | 'label'>): { q: string; how?: string } => ASK[i.widget ?? ''] ?? { q: `${i.label}?` };
