import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/partner-statements/[id]: every line, the check, the approval and a correction. */
export const PartnerStatement = ({ params }: ScreenProps) => <OpsPage name="partner_statement" id={params.id} />;
