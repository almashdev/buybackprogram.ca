import { partnerTermsPdf } from '@/server/partner';

export const dynamic = 'force-dynamic';
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const v = new URL(req.url).searchParams.get('v');
  return v && !/^\d{1,6}$/.test(v) ? new Response('Not found', { status: 404 }) : partnerTermsPdf((await params).token, v ? Number(v) : null);
}
