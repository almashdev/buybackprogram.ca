import { TypeHub, typeHubMetadata } from '@/features/seo/TypeHub';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => typeHubMetadata('ipad');
export default function SellType() { return <TypeHub type="ipad" />; }
