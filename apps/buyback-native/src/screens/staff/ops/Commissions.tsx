import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/commissions: the website page, drawn natively (OpsPage). */
export const Commissions = ({ query }: ScreenProps) => <OpsPage name="commissions" query={query} />;
