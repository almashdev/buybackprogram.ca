import { handledBy } from '../portal/menu.ts';

/** A guide's link to a page this role may not open becomes its words, with who handles it. */
export const plainClosedLinks = (role: string, html: string): string => html.replace(/<a\b[^>]*?\bhref="(\/(?:staff|admin)[^"]*)"[^>]*>([\s\S]*?)<\/a>/g,
  (all: string, url: string, words: string) => { const who = handledBy(role, url); return who ? `${words} (${who} handles this)` : all; });
