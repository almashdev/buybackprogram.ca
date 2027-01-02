// The walk's hands (entry.tsx imports this first): React tells it of every page it draws, so the walk can press a button by its name,
// type in a field and read what a page says. It goes round the finger only: the press runs the app's own code, and the keyboard is the phone's.
import type { HostInstance } from 'react-native';
// @ts-expect-error the renderer's own list has no types
import { createPublicInstance } from 'react-native/react-private-interface';
type Fiber = { child: Fiber | null; sibling: Fiber | null; return: Fiber | null; type: unknown; /** the words themselves for a piece of text */ memoizedProps: Record<string, unknown> | string | null; stateNode: unknown };
const roots = new Set<{ current: Fiber }>(), none = () => {};
(globalThis as Record<string, unknown>).__REACT_DEVTOOLS_GLOBAL_HOOK__ = { isDisabled: false, supportsFiber: true, renderers: new Map(), inject: () => 1, checkDCE: none, on: none, emit: none,
  onCommitFiberRoot: (_: number, r: { current: Fiber }) => { roots.add(r); }, onPostCommitFiberRoot: none, onCommitFiberUnmount: none, setStrictMode: none };

/** Every drawn part in the order of the page; the page on top is the last one. */
function all(from?: Fiber): Fiber[] {
  const out: Fiber[] = [], go: Array<Fiber | null> = from ? [from.child] : [...roots].map((r) => r.current).reverse();
  while (go.length) { const f = go.pop(); if (!f) continue; out.push(f); go.push(f.sibling, f.child); }
  return out;
}
/** What a finger can reach: the open sheet when there is one, else every page. */
const reach = (): Fiber[] => { const a = all(), sheet = a.filter((f) => f.type === 'RCTModalHostView' || f.type === 'ModalHostView').pop(); return sheet ? all(sheet) : a; };
const up = (f: Fiber, is: (x: Fiber) => boolean): Fiber | null => { for (let x = f.return; x; x = x.return) if (is(x)) return x; return null; };
const props = (f: Fiber): Record<string, unknown> => (f.memoizedProps && typeof f.memoizedProps === 'object' ? f.memoizedProps : {});
const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
/** How many times a text that means a fault stands on the pages that are open. */
export const holds = (text: string) => all().filter((f) => isField(f) && props(f).text === text || typeof props(f).onChangeText === 'function' && props(f).value === text).length;
export const says = (words: string) => all().filter((f) => typeof f.memoizedProps === 'string' && (f.memoizedProps as string).includes(words)).length;
const named = (f: Fiber, name: string) => { const p = props(f); return [p.accessibilityLabel, p.label, p.title].some((x) => typeof x === 'string' && (x === name || x.startsWith(`${name}: `) || (name.startsWith('~') && x.includes(name.slice(1))))); };
/** Presses a button by its name; `~words` finds one that holds the words. With `high` (a film) it is first brought into sight, as a person would. */
export async function press(name: string, high = 0): Promise<string> {
  const find = () => reach().filter((f) => typeof props(f).onPress === 'function' && !props(f).disabled && named(f, name)).pop();
  for (let n = 0; n < 40; n++) {
    if (find()) { if (high) { await show(find()!, high); await wait(900); } const hit = find(); if (!hit) continue; void (props(hit).onPress as (e: object) => unknown)({ nativeEvent: {}, stopPropagation: none, preventDefault: none }); return ''; }
    await wait(250);
  }
  return `no button "${name}" to press`;
}
/** Ticks every open box of the page. */
export async function tick(high: number): Promise<number> {
  const boxes = () => all().filter((f) => { const p = props(f); return typeof f.type === 'string' && p.accessibilityRole === 'checkbox' && (p.accessibilityState as { checked?: boolean } | undefined)?.checked === false; });
  let n = 0;
  for (let b = boxes()[0]; b && n < 12; b = boxes()[0], n++) { const hit = up(b, (x) => typeof props(x).onPress === 'function'); if (!hit) break; await show(b, high); (props(hit).onPress as (e: object) => void)({ nativeEvent: {}, stopPropagation: none, preventDefault: none }); await wait(500); }
  return n;
}
export type Box = { y: number; height: number };
const box = (h: HostInstance) => new Promise<Box>((r) => { h.measureInWindow((_x, y, _w, height) => r({ y, height })); });
/** A part of the page as the phone knows it. React makes this handle only when somebody asks for it, so a part nobody has touched has none yet: it is made here the same way (getPublicInstance in the renderer). */
type Canonical = { publicInstance: HostInstance | null; nativeTag: number; viewConfig: unknown; internalInstanceHandle: unknown; publicRootInstance?: unknown };
const host = (f: Fiber) => { const c = (f.stateNode as { canonical: Canonical }).canonical; return c.publicInstance ??= (createPublicInstance as (...a: unknown[]) => HostInstance)(c.nativeTag, c.viewConfig, c.internalInstanceHandle, c.publicRootInstance ?? null); };
const isField = (f: Fiber) => typeof f.type === 'string' && /^RCT(Singleline|Multiline)TextInputView$/.test(f.type) && props(f).editable !== false;
type List = { scrollTo: (p: { y: number; animated: boolean }) => void };
const listOf = (f: Fiber) => up(f, (x) => typeof (x.stateNode as { scrollTo?: unknown } | null)?.scrollTo === 'function');
const inside = (list: Fiber) => { const a = all(); return a.slice(a.indexOf(list)).find((x) => x.type === 'RCTScrollContentView'); };
/** Glides the page until a part stands in its middle. A part that is in sight stays where it is. */
async function show(f: Fiber, high: number): Promise<void> {
  const a = all(), own = typeof f.type === 'string' ? f : a.slice(a.indexOf(f)).find((x) => typeof x.type === 'string' && x.type.startsWith('RCT')), list = listOf(f), inner = list && inside(list);
  if (!own || !list || !inner) return;
  const [at, top] = [await box(host(own)), await box(host(inner))]; if (at.y > 130 && at.y + at.height < high - 120) return;
  (list.stateNode as List).scrollTo({ y: Math.max(0, at.y - top.y - high * 0.4), animated: true }); await wait(900);
}
/** Reads a page from its top to its end, a screen at a time, for a film. */
export async function stroll(high: number, most = 3): Promise<void> {
  const inner = all().filter((x) => x.type === 'RCTScrollContentView' && listOf(x)).sort((x, y) => all().indexOf(x) - all().indexOf(y)).pop(); const list = inner && listOf(inner); if (!inner || !list) return;
  const { height } = await box(host(inner));
  for (let n = 1; n <= most && n * high * 0.6 < height - high * 0.5; n++) { (list.stateNode as List).scrollTo({ y: n * high * 0.6, animated: true }); await wait(1700); }
}
/** Types in a field by its name, a word at a time, for a film. */
export async function typeIn(name: string, text: string, high: number): Promise<string> {
  const find = () => reach().filter((f) => isField(f) && named(f, name)).pop(); let f = find();
  for (let n = 0; n < 24 && !f; n++) { await wait(250); f = find(); }
  if (!f) return `no field "${name}"`;
  await show(f, high); host(f).focus(); await wait(1000); let so = '';
  for (const word of text.split(/(?<= )/)) { so += word; const now = find(), set = now && up(now, (x) => typeof props(x).onChangeText === 'function'); if (!set) return `the field "${name}" takes no text`; (props(set).onChangeText as (t: string) => void)(so); await wait(260); }
  return '';
}
/** Types in the lowest field of the page on top: scrolled to the bottom of the screen first, as a person would find it, then touched. Answers where the field stands then. */
export async function typeLowest(text: string, high: number, /** whether the keyboard is up */ shown: () => boolean): Promise<{ label: string; field: Box }> {
  let f: Fiber | undefined;
  for (let n = 0; n < 40 && !(f = all().filter(isField).pop()); n++) await wait(250);
  if (!f) throw new Error('no field on this page');
  const list = listOf(f), h = host(f);
  if (list) {
    const inner = inside(list);
    if (inner) { const [at, top] = [await box(h), await box(host(inner))]; (list.stateNode as List).scrollTo({ y: Math.max(0, at.y - top.y - (high - at.height - 140)), animated: false }); await wait(700); }
  }
  h.focus(); await wait(1600); let late = false; for (let n = 0; n < 24 && !shown(); n++) { late = true; await wait(250); } if (late) await wait(1500); // the first keyboard of a fresh Simulator takes seconds, and the page moves after it
  const set = up(f, (x) => typeof props(x).onChangeText === 'function'); if (!set) throw new Error('the field takes no text');
  (props(set).onChangeText as (t: string) => void)(text); await wait(700);
  // where the field stands once the page has stopped moving: on a busy Mac the glide after the first keyboard was still on its way
  let at = await box(h); for (let n = 0, same = 0; n < 12 && same < 3; n++) { await wait(300); const now = await box(h); same = now.y === at.y && now.height === at.height ? same + 1 : 0; at = now; }
  return { label: String(props(f).accessibilityLabel ?? ''), field: at };
}
