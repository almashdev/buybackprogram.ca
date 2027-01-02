import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/partner-statements: one statement a month for each referral partner (OpsPage). */
export const PartnerStatements = ({ query }: ScreenProps) => <OpsPage name="partner_statements" query={query} />;
