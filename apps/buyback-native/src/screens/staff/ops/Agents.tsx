import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/agents (REQ-050): the website page, drawn natively (OpsPage). */
export const Agents = ({ query }: ScreenProps) => <OpsPage name="agents" query={query} />;
