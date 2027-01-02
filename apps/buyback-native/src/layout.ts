// How a window is used, from its size and its safe area, worked out again at every drawing: a phone, a folded or opened iPhone Duo, a window
// beside another app and an iPad all come through here. Pure, tested with npm test. No device names and no "is it a tablet" checks.
export type Insets = { left: number; right: number };
/** The count on a tab's icon: a wider number hangs further out on the right, so the icon stays readable. */
export const badgeAt = (n: number, side: boolean) => { const minWidth = n > 99 ? 32 : n > 9 ? 26 : 18; return { minWidth, end: -3 - (minWidth - 18) - (side ? 5 : 0), top: side ? -5 : -3 }; };
/** The width of the tabs when they stand at the side. */
export const BAR = 88;
/** A list and the page of one of its rows stand side by side from this much free width. */
export const SPLIT_AT = 700;

/** The tabs stand at the side when the window is wide, and when it is low and wide enough to spare the width. */
export const sideTabs = (w: number, h: number) => w >= 768 || (w > h && w >= 600);

/** The height of the tabs at the bottom, over the phone's own edge. Larger text: the bar grows with its labels, up to where five of them still fit. */
export const tabsHeight = (fontScale: number): number => Math.round(40 + 16 * Math.min(Math.max(fontScale, 1), 1.2));

/** Whether two panes fit, and how wide the first one is. `bar` is what stands left of the panes. On a window that opens like a book the panes
 *  meet at its middle, so nothing to read or tap lies across the fold; on a larger one the list stays 400 wide. */
export function panes(w: number, i: Insets, bar: number): { split: boolean; list: number } {
  const split = w - i.left - i.right - bar >= SPLIT_AT;
  return { split, list: split ? (w >= 1000 ? 400 : Math.max(300, Math.round(w / 2 - i.left - bar))) : 0 };
}

/** Where the list beside an opened page starts. That page runs on under the system's bar (`under`, `top` high) and keeps its own words clear of it. With
 *  the no-signal line over both, the line has made that room already: both start right below it. */
export const besideTop = (under: boolean, line: boolean, top: number): number => (under && !line ? top : 0);
