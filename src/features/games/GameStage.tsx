'use client';
import { lazy, Suspense, type ComponentType } from 'react';
import { MuteButton, buzz, confetti, play as sfx } from '@almash/kit/fx';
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
const COLOURS = ['#F59E0B', '#FFFFFF', '#FBBF24', '#0d1830', '#4ade80'];
// the kit's fx on every game: a tap sound on the game's buttons, a sound, a short buzz and confetti on the win (all muted by
// the sound switch, none with reduced motion), and the sound switch itself in the stage's corner
export default function GameStage({ kind, onReveal, ...p }: GameProps & { kind: GameKind }) {
  const Game = C[kind];
  const win = () => { sfx('reveal'); buzz(24); confetti({ colors: COLOURS, count: 80, y: 0.55 }); onReveal(); };
  return (
    <div className="fxg" onClickCapture={(e) => { if ((e.target as HTMLElement).closest('[data-testid^="game-"]')) { sfx('tap'); buzz(8); } }}>
      <MuteButton className="fxg__mute" />
      <Suspense fallback={<div className="ajg-stage" aria-busy="true" />}><Game {...p} onReveal={win} /></Suspense>
    </div>
  );
}
