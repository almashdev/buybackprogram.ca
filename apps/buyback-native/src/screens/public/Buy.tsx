import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Buy: a page of the site drawn from its server doc (see DocPage). */
export const Buy = (p: ScreenProps) => <DocPage {...p} />;
