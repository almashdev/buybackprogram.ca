'use client';
import { ShareButton as KitShareButton } from '@almash/kit/native/ShareButton';

// Share a page through the phone's share sheet, in the store app only: the kit's one button (REQ-078).
export function ShareButton({ title, path, className = 'border border-navy text-navy font-semibold px-4 py-2 rounded-lg' }: { title: string; path: string; className?: string }) {
  return <KitShareButton title={title} path={path} text={`${title} at BuyBack Program`} className={className} />;
}
