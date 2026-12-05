import type { Metadata } from 'next';
import { GridPage, gridMetadata } from '@/features/seo/GridPage';

// almash REQ-071: /cash-for/<model>[/<storage>/<condition>][/for/<use>][/in/<place>] is built when asked; an unknown address answers 404.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string[] }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => gridMetadata('cash-for', (await params).slug);
export default async function Grid({ params }: P) { return <GridPage verb="cash-for" parts={(await params).slug} />; }
