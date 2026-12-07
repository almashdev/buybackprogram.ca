import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/money: the website page, drawn natively (OpsPage). */
export const Money = ({ query }: ScreenProps) => <OpsPage name="money" query={query} />;
