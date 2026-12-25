import { TypeHub, typeHubMetadata } from '@/features/seo/TypeHub';

export const dynamic = 'force-dynamic';
export const generateMetadata = () => typeHubMetadata('google-pixel');
export default function SellType() { return <TypeHub type="google-pixel" />; }
