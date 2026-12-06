'use client';
import { AppUnlockCard as KitAppUnlockCard } from '@almash/kit/native/AppUnlockCard';
import { UNLOCK_KEY } from './unlock';

// Face ID or fingerprint unlock on the profile, in the store app only: the kit's one card (REQ-078) in this brand's style.
export function AppUnlockCard() {
  return <KitAppUnlockCard appName="BuyBack Program" androidTitle="Unlock BuyBack Program" unlockKey={UNLOCK_KEY} classes={{ section: 'rounded-xl border border-border bg-card p-5 space-y-3', title: 'font-[var(--font-clash)] text-navy text-xl font-semibold', label: 'flex gap-3 items-start', text: 'text-sm text-grey-text', msg: 'text-sm text-grey-text' }} />;
}
