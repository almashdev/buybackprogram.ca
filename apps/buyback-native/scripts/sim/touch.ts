// The walk's hands (entry.tsx imports this first): React tells it of every page it draws, so the walk can press a button by its name,
// type in a field and read what a page says. It goes round the finger only: the press runs the app's own code, and the keyboard is the phone's.
import type { HostInstance } from 'react-native';
type Fiber = { child: Fiber | null; sibling: Fiber | null; return: Fiber | null; type: unknown; /** the words themselves for a piece of text */ memoizedProps: Record<string, unknown> | string | null; stateNode: unknown };
const roots = new Set<{ current: Fiber }>(), none = () => {};
(globalThis as Record<string, unknown>).__REACT_DEVTOOLS_GLOBAL_HOOK__ = { isDisabled: false, supportsFiber: true, renderers: new Map(), inject: () => 1, checkDCE: none, on: none, emit: none,
  onCommitFiberRoot: (_: number, r: { current: Fiber }) => { roots.add(r); }, onPostCommitFiberRoot: none, onCommitFiberUnmount: none, setStrictMode: none };

/** Every drawn part in the order of the page; the page on top is the last one. */
function all(): Fiber[] {
  const out: Fiber[] = [], go: Array<Fiber | null> = [...roots].map((r) => r.current).reverse();
  while (go.length) { const f = go.pop(); if (!f) continue; out.push(f); go.push(f.sibling, f.child); }
  return out;
}
const up = (f: Fiber, is: (x: Fiber) => boolean): Fiber | null => { for (let x = f.return; x; x = x.return) if (is(x)) return x; return null; };
const props = (f: Fiber): Record<string, unknown> => (f.memoizedProps && typeof f.memoizedProps === 'object' ? f.memoizedProps : {});
const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
/** How many times a text that means a fault stands on the pages that are open. */
export const says = (words: string) => all().filter((f) => typeof f.memoizedProps === 'string' && (f.memoizedProps as string).includes(words)).length;
export async function press(name: string): Promise<string> {
  for (let n = 0; n < 40; n++) {
    const hit = all().filter((f) => { const p = props(f); return typeof p.onPress === 'function' && !p.disabled && (p.accessibilityLabel === name || p.label === name || p.title === name); }).pop();
    if (hit) { void (props(hit).onPress as (e: object) => unknown)({ nativeEvent: {}, stopPropagation: none, preventDefault: none }); return ''; }
    await wait(250);
  }
  return `no button "${name}" to press`;
}
export type Box = { y: number; height: number };
const box = (h: HostInstance) => new Promise<Box>((r) => { h.measureInWindow((_x, y, _w, height) => r({ y, height })); });
const host = (f: Fiber) => { const c = (f.stateNode as { canonical: { publicInstance: HostInstance | null } }).canonical; if (!c.publicInstance) throw new Error('a part of the page without its handle'); return c.publicInstance; };
const isField = (f: Fiber) => typeof f.type === 'string' && /^RCT(Singleline|Multiline)TextInputView$/.test(f.type) && props(f).editable !== false;
/** Types in the lowest field of the page on top: scrolled to the bottom of the screen first, as a person would find it, then touched. Answers where the field stands then. */
export async function typeLowest(text: string, high: number, /** whether the keyboard is up */ shown: () => boolean): Promise<{ label: string; field: Box }> {
  let f: Fiber | undefined;
  for (let n = 0; n < 40 && !(f = all().filter(isField).pop()); n++) await wait(250);
  if (!f) throw new Error('no field on this page');
  const list = up(f, (x) => typeof (x.stateNode as { scrollTo?: unknown } | null)?.scrollTo === 'function'), h = host(f);
  if (list) {
    const a = all(), inner = a.slice(a.indexOf(list)).find((x) => x.type === 'RCTScrollContentView');
    if (inner) { const [at, top] = [await box(h), await box(host(inner))]; (list.stateNode as { scrollTo: (p: object) => void }).scrollTo({ y: Math.max(0, at.y - top.y - (high - at.height - 140)), animated: false }); await wait(700); }
  }
  h.focus(); await wait(1600); for (let n = 0; n < 24 && !shown(); n++) await wait(250); // the first keyboard of a fresh Simulator takes seconds
  const set = up(f, (x) => typeof props(x).onChangeText === 'function'); if (!set) throw new Error('the field takes no text');
  (props(set).onChangeText as (t: string) => void)(text); await wait(700);
  return { label: String(props(f).accessibilityLabel ?? ''), field: await box(h) };
}
