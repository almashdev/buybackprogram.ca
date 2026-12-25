'use client';
import { GameStage as KitStage, type GameStageProps } from '@almash/kit/games/GameStage';
import type { GameThemeValue } from '@almash/kit/games/theme';
import './games.css';

// The prize games live in the kit (REQ-078); BuyBack sets only its look and words here.
const THEME: GameThemeValue = {
  p: 'ajg', primary: 'btn amber', ghost: 'btn ghost', mark: 'BB',
  pack: { brand: 'BuyBack', sub: 'Bonus pack', art: ['Old phone', 'Spring clean', 'Drawer find', 'Upgrade day', 'Fast cash', 'Trade up', 'New home', 'Fair price'] },
  wheel: { slices: ['#0F1B2D', '#F59E0B', '#FFFFFF'], text: ['#FFFFFF', '#0F1B2D', '#0F1B2D'], ring: '#0F1B2D', hub: '#FFFFFF' },
  plinko: { board: '#0F1B2D', slot: '#1E3A5F', mid: '#B45309', hitText: '#8A5A0B', disc: '#F59E0B' },
  words: { prize: 'prize', off: 'on your sale' }
};
const COLOURS = ['#F59E0B', '#FFFFFF', '#FBBF24', '#0d1830', '#4ade80'];
// The kit draws the short word at full size up to four letters: "$10 extra" came out about 5px tall in a slot, so "$10".
const brief = <T extends { short: string }>(w: T): T => ({ ...w, short: w.short.replace(/ extra$/, '') });
export default function GameStage(p: Omit<GameStageProps, 'theme' | 'colours'>) { return <KitStage {...p} prize={brief(p.prize)} prizes={p.prizes.map(brief)} theme={THEME} colours={COLOURS} />; }
