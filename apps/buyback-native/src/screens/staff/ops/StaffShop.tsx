import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/shop: the website page, drawn natively (OpsPage). */
export const StaffShop = ({ query }: ScreenProps) => <OpsPage name="shop" query={query} />;
