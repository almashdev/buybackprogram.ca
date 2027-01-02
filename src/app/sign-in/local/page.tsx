import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { env } from '@/lib/env';
import { LocalForm } from './LocalForm';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Local admin sign-in | BuyBack Program', robots: { index: false, follow: false } };
// Shown only while the deploy switch is on. Normal sign-in is through the hub.
export default function LocalSignIn() {
  if (!env.breakGlass) notFound();
  return <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#0F1B2D', color: '#fff', padding: '1.5rem' }}><div style={{ maxWidth: '22rem', width: '100%' }}>
    <h1 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '.5rem' }}>Local admin sign-in</h1><p style={{ opacity: .75, fontSize: '.9rem', marginBottom: '1rem' }}>For use only while you cannot sign in through the hub. It works for 30 minutes at a time, never sends money, and every use is recorded.</p><LocalForm /></div></main>;
}
