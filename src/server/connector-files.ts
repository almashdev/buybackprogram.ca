import 'server-only';
import { checkFileUrl, signFileUrl } from '@almash/kit/storage';
import { env } from '@/lib/env';

// Connector file links (0066; CarmaCars r50 3870): a file a connector read named (an ID image, a device photo) as a link
// signed for ten minutes with the session secret and bound to the document and to the person whose key asked. The file
// route asks app.document_open again as that person, so the database's rules (ID images: Finance and Admin, audited) hold.
const BASE = '/api/connector/file';
export const FILE_LINK_SECONDS = 600;

export async function connectorFileLink(docId: string, staffId: string): Promise<string> {
  return `${env.appUrl}${await signFileUrl(env.sessionSecret, 'GET', `${docId}/${staffId}`, { ttlSeconds: FILE_LINK_SECONDS, base: BASE })}`;
}

/** The document and the person of a link, or null when the link is wrong or past its time. */
export async function readConnectorFileLink(parts: string[], q: URLSearchParams): Promise<{ docId: string; staffId: string } | null> {
  if (parts.length !== 2 || !parts.every((x) => /^[0-9a-f-]{36}$/.test(x))) return null;
  return (await checkFileUrl(env.sessionSecret, 'GET', parts.join('/'), q)) ? { docId: parts[0]!, staffId: parts[1]! } : null;
}
