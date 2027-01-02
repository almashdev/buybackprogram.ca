import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/invoices: what is owed to us, and a new invoice (OpsPage). */
export const Invoices = ({ query }: ScreenProps) => <OpsPage name="invoices" query={query} />;
