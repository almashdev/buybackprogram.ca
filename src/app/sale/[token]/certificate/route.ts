import { wipeCertificatePdf } from '@/server/certificate';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return /^[0-9a-f]{32,80}$/.test(token) ? wipeCertificatePdf(token) : new Response('Not found', { status: 404 });
}
