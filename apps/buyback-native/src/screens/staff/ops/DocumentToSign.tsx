import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/documents/[id]: who signs, a reminder and a withdrawal. */
export const DocumentToSign = ({ params }: ScreenProps) => <OpsPage name="document" id={params.id} />;
