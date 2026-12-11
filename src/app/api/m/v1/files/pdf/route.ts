import { pdfFromToken, makePdf } from '@/features/mobile/modules/files-pdf';

// A company PDF for the app's native viewer, by a ten minute signed token (made by POST /staff/files/link).
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const t = pdfFromToken(new URL(req.url).searchParams.get('t'));
  if (!t) return new Response('This link has ended. Open the file again.', { status: 404, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  try { return await makePdf(t.staffId, t.what); } catch { return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } }); }
}
