import { OfferPage, offerMetadata } from '@/features/seo/OfferPage';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ model: string; place: string }> };
export const generateMetadata = async ({ params }: P) => offerMetadata({ family: 'sell', ...(await params) });
export default async function SellPlace({ params }: P) { return <OfferPage family="sell" {...(await params)} />; }
