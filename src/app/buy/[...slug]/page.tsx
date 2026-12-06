import type { Metadata } from 'next';
import { BuyPage, buyMetadata } from '@/features/buy/BuyPage';

// REQ-082: /buy/<model>[/<grade>][/in/<place>] is built when asked; an unknown address answers 404.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string[] }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => buyMetadata((await params).slug);
export default async function Buy({ params }: P) { return <BuyPage parts={(await params).slug} />; }
