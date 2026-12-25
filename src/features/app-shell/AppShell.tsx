'use client';
import './app-shell.css';
import KitAppShell from '@almash/kit/native/AppShell';
import { signOut } from '@/features/seller/actions';
import { forget } from '@/features/uploads/boxes';
import { registerPush } from '@/features/push/actions';
import { appPathOf } from '@/lib/native/shell';
import { UNLOCK_KEY } from './unlock';

// The store app's layer over the site: the kit's one app shell (@almash/kit/native/AppShell, REQ-078) with this brand's
// name, mark, buttons and actions. Loaded only inside the app (AppShellMount).
export default function AppShell() {
  return <KitAppShell appName="BuyBack Program" androidTitle="Unlock BuyBack Program" unlockKey={UNLOCK_KEY} appPathOf={appPathOf}
    mark={<>{/* eslint-disable-next-line @next/next/no-img-element -- a small local SVG on the lock screen */}
    <img src="/brand/buyback-mark.svg" alt="" width={72} height={72} /></>}
    onPushToken={(token, platform) => void registerPush({ token, platform, device: 'Phone' })} signOut={async () => { await forget('seller', 'link'); await signOut(); }}
    buttons={{ open: { 'data-bm': 'primary', className: 'bg-amber text-navy font-semibold px-4 py-2 rounded-lg btn--sm' }, close: { className: 'border border-navy text-navy font-semibold px-4 py-2 rounded-lg' }, unlock: { 'data-bm': 'primary', className: 'bg-amber text-navy font-semibold px-4 py-2 rounded-lg btn--sm' } }} />;
}
