'use client';
import { lazy, Suspense, type ComponentType } from 'react';
import type { GameKind } from './rules';
import type { GameProps } from './types';
import './games.css';

// The stage of the prize card: one of the eight games, each in its own chunk, fetched only when it is shown. This
// file (and the games' styles) loads after a trigger, never with the page.
const LOAD: Record<GameKind, () => Promise<{ default: ComponentType<GameProps> }>> = {
  wheel: () => import('./games/Wheel'), scratch: () => import('./games/Scratch'), cups: () => import('./games/Cups'), plinko: () => import('./games/Plinko'),
  coin: () => import('./games/Coin'), dice: () => import('./games/Dice'), slots: () => import('./games/Slots'), mystery: () => import('./games/Mystery')
};
const C = Object.fromEntries(Object.entries(LOAD).map(([k, f]) => [k, lazy(f)])) as unknown as Record<GameKind, ComponentType<GameProps>>;
export default function GameStage({ kind, ...p }: GameProps & { kind: GameKind }) {
  const Game = C[kind];
  return <Suspense fallback={<div className="ajg-stage" aria-busy="true" />}><Game {...p} /></Suspense>;
}
