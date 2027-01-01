// Buy by kind (REQ-053): the words around a pick, for the site, the app and the tests. Pure. The kinds and the pick itself are in the
// database (app.resale_kinds, app.shop_pick, 0159).
export const PICK_TITLE = 'Pick a kind. We pick the device.';
export const PICK_LEAD = 'The lowest price in the shop for a device that works, and you see it before you ask.';
export const PICK_WORDS = { ask: 'We confirm the price first', none: 'None for sale right now' };
/** A kind as it stands in an address, or ''. */
export const kindOf = (v: unknown): string => (typeof v === 'string' && /^[a-z]{2,12}$/.test(v) ? v : '');
/** Above the device we picked. */
export const pickedText = (label: string): string => `Our pick: the lowest price for ${/^[aeio]/i.test(label) ? 'an' : 'a'} ${label} that works. If somebody buys it first, we offer you the next ${label}, and you decide.`;
