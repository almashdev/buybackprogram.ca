import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/outreach: who we write to, the approval and the words, drawn natively (OpsPage). */
export const Outreach = ({ query }: ScreenProps) => <OpsPage name="outreach" query={query} />;
/** /staff/outreach/[id]: one company, its messages and its history. */
export const OutreachCompany = ({ params }: ScreenProps) => <OpsPage name="outreach_company" id={params.id} />;
