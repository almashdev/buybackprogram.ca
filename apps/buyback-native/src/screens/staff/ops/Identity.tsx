import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/identity: the website page, drawn natively (OpsPage). */
export const Identity = ({ query }: ScreenProps) => <OpsPage name="identity" query={query} />;
