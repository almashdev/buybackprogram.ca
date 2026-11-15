import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mayShow, countShown, shownToday, savedPrize, nextGame, addSeen, unseen, GAMES, wheelSlices, wheelStop, plinkoSlots, plinkoPath, cupSwaps, slotStrip, slotStops, dieFace, coinFlip, shortScale,
  type GameCfg, type GameKind, type PrizeWord } from './rules.ts';

const cfg: GameCfg = { on: true, pages: 3, seconds: 45, exit: true, per_day: 2 };
const now = Date.UTC(2026, 10, 13, 15);
test('the game waits for page views, seconds or exit intent', () => {
  assert.equal(mayShow(cfg, {}, { pages: 1, startedAt: now - 5000 }, now), false);
  assert.equal(mayShow(cfg, {}, { pages: 3, startedAt: now - 5000 }, now), true);
  assert.equal(mayShow(cfg, {}, { pages: 1, startedAt: now - 46_000 }, now), true);
  assert.equal(mayShow(cfg, {}, { pages: 1, startedAt: now, exit: true }, now), true);
  assert.equal(mayShow({ ...cfg, on: false }, {}, { pages: 9, startedAt: 0 }, now), false);
});
test('a cap per day, a rest after a close and after a claim', () => {
  let m = countShown(countShown({}, now), now);
  assert.equal(shownToday(m, now), 2);
  assert.equal(mayShow(cfg, m, { pages: 9, startedAt: 0 }, now), false);
  assert.equal(shownToday(m, now + 86_400_000), 0);
  assert.equal(mayShow(cfg, { closedAt: now - 60_000 }, { pages: 9, startedAt: 0 }, now), false);
  assert.equal(mayShow(cfg, { claimedAt: now - 5 * 86_400_000 }, { pages: 9, startedAt: 0 }, now), false);
  m = { claimedAt: now - 31 * 86_400_000 };
  assert.equal(mayShow(cfg, m, { pages: 9, startedAt: 0 }, now), true);
});
test('a won prize stays saved until claimed or 14 days', () => {
  assert.equal(savedPrize({ won: { label: 'x', at: now - 1000 } }, now)?.label, 'x');
  assert.equal(savedPrize({ won: { label: 'x', at: now - 1000 }, claimedAt: now }, now), null);
  assert.equal(savedPrize({ won: { label: 'x', at: now - 15 * 86_400_000 } }, now), null);
});

// Ported with the games: the rotation, and that every game lands on the prize the database drew.
const PRIZES: PrizeWord[] = [{ key: 'fee_25', short: '25%', label: '25% off the service fee' }, { key: 'fee_50', short: '50%', label: '50% off the service fee' }, { key: 'again', short: 'AGAIN', label: 'another go', replay: true }, { key: 'fee_100', short: '100%', label: 'No service fee' }];
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
test('eight games: every game once before one repeats, never the same twice in a row', () => {
  assert.equal(GAMES.length, 8);
  assert.ok(GAMES.includes('wheel') && GAMES.includes('slots'));
  let seen: GameKind[] = []; let last: GameKind | undefined; const round: GameKind[] = [];
  for (let i = 0; i < 8; i++) { const g = nextGame({ seen, last, r: rand })!; assert.ok(!round.includes(g), g); round.push(g); seen = addSeen(seen, g); last = g; }
  assert.deepEqual(seen, [last]);
  for (let i = 0; i < 50; i++) { const g = nextGame({ seen, last, r: rand })!; assert.notEqual(g, last); seen = addSeen(seen, g); last = g; }
});
test('games turned off never come; one game on repeats; none on gives none', () => {
  const weights = { wheel: 1, coin: 0, dice: 3 };
  for (let i = 0; i < 100; i++) assert.ok(['wheel', 'dice'].includes(nextGame({ weights, r: rand })!));
  assert.equal(nextGame({ weights: { coin: 1 }, seen: ['coin'], last: 'coin', r: rand }), 'coin');
  assert.equal(nextGame({ weights: {}, r: rand }), null);
  assert.deepEqual(unseen(['wheel'], ['wheel', 'coin']), ['coin']);
});
test('the wheel: 12 slices, every prize on it, and it stops inside a slice of the drawn prize', () => {
  const s = wheelSlices(PRIZES);
  assert.equal(s.length, 12);
  for (const p of PRIZES) assert.ok(s.some((x) => x.key === p.key), p.key);
  assert.equal(s.filter((x) => x.key === 'fee_25').length, 6);
  for (const p of PRIZES) for (let i = 0; i < 500; i++) {
    const { degrees } = wheelStop(s, p.key, rand);
    assert.equal(s[Math.floor(((360 - (degrees % 360)) % 360) / 30)]!.key, p.key);
    assert.ok(degrees >= 5 * 360);
  }
});
test('Plinko: 9 slots, the rarest in the middle, every path ends in a slot of the prize', () => {
  const slots = plinkoSlots(PRIZES);
  assert.equal(slots.length, 9);
  assert.equal(slots[4]!.key, 'fee_100');
  for (const p of PRIZES) for (let i = 0; i < 500; i++) {
    const { slot, moves } = plinkoPath(slots, p.key, rand);
    assert.equal(moves.length, 8);
    assert.equal(moves.filter(Boolean).length, slot);
    assert.equal(slots[slot]!.key, p.key);
  }
});
test('the cups shuffle seven times, never the same swap twice in a row', () => {
  const s = cupSwaps(rand);
  assert.equal(s.length, 7);
  for (let i = 1; i < s.length; i++) assert.notDeepEqual(s[i], s[i - 1]);
});
test('the reels stop on the drawn prize three times; dice and coin are for show; long words shrink', () => {
  const strip = slotStrip(PRIZES);
  for (const p of PRIZES) for (const at of slotStops(strip, p.key, rand)) assert.equal(strip[at]!.key, p.key);
  for (let i = 0; i < 100; i++) { const f = dieFace(rand); assert.ok(f >= 1 && f <= 6); assert.ok(['heads', 'tails'].includes(coinFlip(rand))); }
  assert.equal(shortScale('25%'), 1); assert.ok(shortScale('AGAIN') < 1);
});
