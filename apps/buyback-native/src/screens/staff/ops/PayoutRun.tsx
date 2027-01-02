import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/payout-run: what is due to sellers, partners and staff, one approval, then each payment ticked off (OpsPage). */
export const PayoutRun = ({ query }: ScreenProps) => <OpsPage name="payout_run" query={query} />;
