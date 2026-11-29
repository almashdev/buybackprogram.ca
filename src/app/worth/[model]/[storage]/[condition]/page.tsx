import { OfferPage, offerMetadata } from '@/features/seo/OfferPage';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ model: string; storage: string; condition: string }> };
export const generateMetadata = async ({ params }: P) => offerMetadata({ family: 'worth', ...(await params) });
export default async function WorthOne({ params }: P) { return <OfferPage family="worth" {...(await params)} />; }
