import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/outreach/[id]: one company, its messages and its history. */
export const OutreachCompany = ({ params }: ScreenProps) => <OpsPage name="outreach_company" id={params.id} />;
