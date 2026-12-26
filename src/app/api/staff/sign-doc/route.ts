import { signDocs, signStaff } from '@/server/sign-docs';

// Documents to sign (kit sign-docs): GET ?q= finds who signs, POST uploads a PDF. The database checks the role.
export const dynamic = 'force-dynamic';
export const GET = async (req: Request) => signDocs.staffList(req, await signStaff());
export const POST = GET;
