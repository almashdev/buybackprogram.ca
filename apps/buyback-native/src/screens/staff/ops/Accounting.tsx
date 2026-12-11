import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/accounting: the website page, drawn natively (OpsPage). */
export const Accounting = ({ query }: ScreenProps) => <OpsPage name="accounting" query={query} />;
