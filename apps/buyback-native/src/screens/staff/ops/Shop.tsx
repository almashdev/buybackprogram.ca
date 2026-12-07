import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/shop: the website page, drawn natively (OpsPage). */
export const Shop = ({ query }: ScreenProps) => <OpsPage name="shop" query={query} />;
