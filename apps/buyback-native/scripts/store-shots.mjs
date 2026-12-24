// The store pictures: plain captures of the app in, captioned pictures at the stores' exact sizes out.
//   node apps/buyback-native/scripts/store-shots.mjs <captures>     (from the repo root; <captures>/<device>/01.png, 02.png ...)
// The captions, the order and the sizes come from store/screenshots.json. sharp is the repo root's own.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const store = join(dirname(fileURLToPath(import.meta.url)), '..', 'store'), from = process.argv[2];
const { devices, shots } = JSON.parse(readFileSync(join(store, 'screenshots.json'), 'utf8'));
if (!from) { console.error('Give the folder of the captures.'); process.exit(1); }
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** Words over at most two lines that fit the width. */
function lines(text, max) { if (text.length <= max) return [text]; const w = text.split(' '); let a = ''; while (w.length && `${a} ${w[0]}`.trim().length <= max) a = `${a} ${w.shift()}`.trim(); return [a, w.join(' ')]; }

let missing = 0;
for (const [device, [W, H]] of Object.entries(devices)) for (const [i, shot] of shots.entries()) {
  const name = `${String(i + 1).padStart(2, '0')}.png`, src = join(from, device, name);
  if (!existsSync(src)) { console.error(`missing: ${src} (${shot.screen})`); missing++; continue; }
  const tablet = W / H > 0.7, size = Math.round(W * (tablet ? 0.052 : 0.075)), said = lines(shot.caption, tablet ? 40 : 20);
  const top = Math.round(size * 1.3 + said.length * size * 1.18), w = Math.round(W * 0.86), h = H - top, r = Math.round(W * 0.045);
  const pic = await sharp(src).resize({ width: w }).extract({ left: 0, top: 0, width: w, height: Math.min(h, Math.round((await sharp(src).metadata()).height * w / (await sharp(src).metadata()).width)) }).toBuffer();
  const mask = Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h + r}" rx="${r}" fill="#fff"/></svg>`);
  const screen = await sharp({ create: { width: w, height: h, channels: 4, background: '#FAFAFA' } }).composite([{ input: pic, left: 0, top: 0 }, { input: mask, blend: 'dest-in' }]).png().toBuffer();
  const words = said.map((t, n) => `<text x="${W / 2}" y="${Math.round(size * 1.35 + n * size * 1.18)}" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-weight="700" font-size="${size}" fill="#fff">${esc(t)}</text>`).join('');
  mkdirSync(join(store, 'screenshots', device), { recursive: true });
  await sharp({ create: { width: W, height: H, channels: 3, background: '#0F1B2D' } }).composite([{ input: Buffer.from(`<svg width="${W}" height="${top}">${words}</svg>`), left: 0, top: 0 }, { input: screen, left: Math.round((W - w) / 2), top }]).removeAlpha().png({ palette: true, quality: 90 }).toFile(join(store, 'screenshots', device, name));
  console.log(`${device}/${name}: ${shot.caption}`);
}
process.exit(missing ? 1 : 0);
