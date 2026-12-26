import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/documents: PDFs sent to be signed (OpsPage). */
export const Documents = ({ query }: ScreenProps) => <OpsPage name="documents" query={query} />;
