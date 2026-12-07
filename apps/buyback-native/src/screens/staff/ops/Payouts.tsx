import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/payouts: the website page, drawn natively (OpsPage). */
export const Payouts = ({ query }: ScreenProps) => <OpsPage name="payouts" query={query} />;
