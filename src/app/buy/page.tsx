import { BuyHub, buyHubMetadata } from '@/features/buy/BuyPage';

export const dynamic = 'force-dynamic';
export const generateMetadata = buyHubMetadata;
export default function Buy() { return <BuyHub />; }
