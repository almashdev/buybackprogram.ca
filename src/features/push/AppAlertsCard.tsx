'use client';
import { AppAlertsCard as KitCard } from '@almash/kit/push/AppAlertsCard';
import { pushState, registerPush, setPushTopics, testPush, unregisterPush } from '@/features/push/actions';
import { ANDROID_CHANNEL, topicLabel } from './topics';
import { PUSH_OFF_KEY } from './PushKeeper';

// Phone alerts in the store app: the kit's card (REQ-078) with BuyBack's words, actions and classes.
const C = {
  section: 'rounded-xl border border-border bg-card p-5 space-y-3', title: 'font-[var(--font-clash)] text-navy text-xl font-semibold',
  list: 'space-y-2', label: 'flex gap-3 items-start', hint: 'text-sm text-grey-text', buttons: 'flex flex-wrap gap-3',
  ghost: 'border border-navy text-navy font-semibold px-4 py-2 rounded-lg', intro: 'text-navy',
  primary: 'bg-amber text-navy font-semibold px-4 py-2 rounded-lg btn--sm', msg: 'text-sm text-grey-text'
};
const ACTIONS = { pushState, registerPush, setPushTopics, testPush, unregisterPush };
export function AppAlertsCard() {
  return <KitCard appName="BuyBack" intro="Get a notice on this phone the moment your offer is ready, your device arrives or your payout is sent."
    actions={ACTIONS} topicLabel={topicLabel} channel={ANDROID_CHANNEL} offKey={PUSH_OFF_KEY} classes={C} primaryProps={{ 'data-bm': 'primary' }} />;
}
