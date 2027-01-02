import type { Metadata } from 'next';
import { RowAsked } from '@almash/kit/list/tools';
import '@almash/kit/list/list.css';
import { KeepPlace } from '@almash/kit/ui/keep-place';
import { PushKeeper } from '@/features/push/PushKeeper';
import { Tray } from '@/features/uploads/Tray';
import { AccountBar } from '@/features/seller/AccountBar';
import { getSeller } from '@/server/seller';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your account | BuyBack Program', robots: { index: false, follow: false } };
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const seller = await getSeller().catch(() => null);
  return <>{children}<KeepPlace /><RowAsked /><PushKeeper /><Tray side="seller" user={seller?.id ?? null} />{seller ? <AccountBar /> : null}</>;
}
