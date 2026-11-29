import { OfferPage, offerMetadata } from '@/features/seo/OfferPage';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ model: string }> };
export const generateMetadata = async ({ params }: P) => offerMetadata({ family: 'worth', model: (await params).model });
export default async function Worth({ params }: P) { return <OfferPage family="worth" model={(await params).model} />; }
