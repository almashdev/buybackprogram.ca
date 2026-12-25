import { publicPhoto } from '@/server/staff-pages';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ handle: string; file: string }> }) { const { handle, file } = await params; return publicPhoto(handle, file); }
