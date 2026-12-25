import { File, Paths } from 'expo-file-system';
import { readRefs, type QuoteRef } from './quoteList';

// The quote list survives closing the app, in the app's own folder on this phone. It holds which devices, no price and nothing about the person.
const file = () => new File(Paths.document, 'quote-list.json');
export async function loadList(): Promise<QuoteRef[]> { try { const f = file(); return f.exists ? readRefs(await f.text()) : []; } catch { return []; } }
export function saveList(refs: QuoteRef[]): void { try { const f = file(); if (refs.length) f.writeSync(JSON.stringify(refs)); else if (f.exists) f.delete(); } catch { /* no space: the list lasts until the app closes */ } }
