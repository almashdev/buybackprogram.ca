import { BusinessPage, businessMetadata } from '@/features/seo/BusinessPage';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => businessMetadata();
export default function Business() { return <BusinessPage />; }
