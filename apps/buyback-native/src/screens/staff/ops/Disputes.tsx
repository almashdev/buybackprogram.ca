import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/disputes: the website page, drawn natively (OpsPage). */
export const Disputes = ({ query }: ScreenProps) => <OpsPage name="disputes" query={query} />;
