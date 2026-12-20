import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/data-checks (REQ-029): the website page, drawn natively (OpsPage). */
export const DataChecks = ({ query }: ScreenProps) => <OpsPage name="data_checks" query={query} />;
