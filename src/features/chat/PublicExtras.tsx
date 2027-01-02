'use client';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';

// The chat button and the prize game, on public pages only. Each loads after the page, in its own chunk.
const ChatWidget = dynamic(() => import('./ChatWidget'), { ssr: false });
const GameGate = dynamic(() => import('@/features/games/GameGate'), { ssr: false });
const PRIVATE = /^\/(staff|admin|account|sale|invoice|sign|sign-in|app|partner|unsubscribe|my-request|call|files|test|certificate|investor|oauth)(\/|$)/;
export function PublicExtras() {
  const path = usePathname() ?? '/';
  if (PRIVATE.test(path)) return null;
  // the game's prize is extra money on a sale to us, so it stays out of the shop, where people buy
  return <><ChatWidget />{/^\/(shop|fr)(\/|$)/.test(path) ? null : <GameGate />}</>;
}
