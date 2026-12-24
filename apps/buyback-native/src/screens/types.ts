import type { ComponentType } from 'react';
/** What every native screen receives for its site path: the filled route params ("/sell/[model]" gives { model }) and the query. */
export type ScreenProps = { path: string; params: Record<string, string>; query: Record<string, string>; /** The part of the page to scroll to, and a counter so the same link works twice. */ hash?: string; n?: number };
export type ScreenComponent = ComponentType<ScreenProps>;
