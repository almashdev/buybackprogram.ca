import type { Metadata } from 'next';
import { Shell } from '@/features/portal/Shell';
import '../portal.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'BuyBack Program portal', robots: { index: false, follow: false } };
export default function PortalLayout({ children }: { children: React.ReactNode }) { return <Shell>{children}</Shell>; }
