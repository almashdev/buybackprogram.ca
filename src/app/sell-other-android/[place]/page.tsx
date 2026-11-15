import { TypePage, typeMetadata } from '@/features/seo/TypePage';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ place: string }> };
export const generateMetadata = async ({ params }: P) => typeMetadata('other-android', (await params).place);
export default async function SellType({ params }: P) { return <TypePage type="other-android" place={(await params).place} />; }
