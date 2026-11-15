import { TypePage, typeMetadata } from '@/features/seo/TypePage';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ place: string }> };
export const generateMetadata = async ({ params }: P) => typeMetadata('iphone', (await params).place);
export default async function SellType({ params }: P) { return <TypePage type="iphone" place={(await params).place} />; }
