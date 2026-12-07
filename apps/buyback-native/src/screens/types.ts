import type { ComponentType } from 'react';
/** What every native screen receives for its site path: the filled route params ("/sell/[model]" gives { model }) and the query. */
export type ScreenProps = { path: string; params: Record<string, string>; query: Record<string, string> };
export type ScreenComponent = ComponentType<ScreenProps>;
