import { LegalPage, legalMetadata } from '@/features/seo/LegalPage';

export const dynamic = 'force-dynamic';
export const metadata = legalMetadata('terms');
export default function Legal() { return <LegalPage code="terms" />; }
