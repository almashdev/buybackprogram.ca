import { TypeHub, typeHubMetadata } from '@/features/seo/TypeHub';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => typeHubMetadata('iphone');
export default function SellType() { return <TypeHub type="iphone" />; }
