import { BrokenPage, brokenMetadata } from '@/features/seo/BrokenPage';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => brokenMetadata();
export default function SellBroken() { return <BrokenPage />; }
