import type { Metadata } from 'next';
import { PushKeeper } from '@/features/push/PushKeeper';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your account | BuyBack Program', robots: { index: false, follow: false } };
export default function AccountLayout({ children }: { children: React.ReactNode }) { return <>{children}<PushKeeper /></>; }
