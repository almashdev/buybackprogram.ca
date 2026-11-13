import { BusinessPage, businessMetadata } from '@/features/seo/BusinessPage';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ place: string }> };
export const generateMetadata = async ({ params }: P) => businessMetadata((await params).place);
export default async function BusinessPlace({ params }: P) { return <BusinessPage place={(await params).place} />; }
