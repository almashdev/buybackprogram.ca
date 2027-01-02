import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/invoices/[id]: the lines, send it, payments and the history. */
export const Invoice = ({ params }: ScreenProps) => <OpsPage name="invoice" id={params.id} />;
