'use client';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';

// The chat button and the prize game, on public pages only. Each loads after the page, in its own chunk.
const ChatWidget = dynamic(() => import('./ChatWidget'), { ssr: false });
const GameGate = dynamic(() => import('@/features/games/GameGate'), { ssr: false });
const PRIVATE = /^\/(staff|admin|account|sale|sign-in|app|partner|unsubscribe|my-request|files|test|certificate)(\/|$)/;
export function PublicExtras() {
  const path = usePathname() ?? '/';
  if (PRIVATE.test(path)) return null;
  return <><ChatWidget /><GameGate /></>;
}
