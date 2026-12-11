import { BODY_LIMITS, investorPdf, readCall } from '@/features/mobile/modules/files-upload';

// An Admin adds an investor document (a PDF) from the app. The database checks the Admin role.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const c = await readCall(req, BODY_LIMITS.pdf, '/admin/investor/upload');
  return c instanceof Response ? c : investorPdf(c.staffId, c.body);
}
