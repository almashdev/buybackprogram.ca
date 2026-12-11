import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/risk: the website page, drawn natively (OpsPage). */
export const Risk = ({ query }: ScreenProps) => <OpsPage name="risk" query={query} />;
