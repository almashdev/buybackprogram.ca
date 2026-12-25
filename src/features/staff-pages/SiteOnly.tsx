'use client';
import { useSyncExternalStore, type ReactNode } from 'react';

const never = () => () => undefined;
/** This site's own extras (visit counting and its cookie notice, chat, the game) stay off a page that stands on a person's own domain. */
export function SiteOnly({ children }: { children: ReactNode }) {
  return useSyncExternalStore(never, () => !document.querySelector('[data-own-page]'), () => false) ? children : null;
}
