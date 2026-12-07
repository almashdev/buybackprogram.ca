import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/disputes/[id]: one dispute's evidence pack. */
export const Dispute = ({ params }: ScreenProps) => <OpsPage name="dispute" id={params.id} />;
