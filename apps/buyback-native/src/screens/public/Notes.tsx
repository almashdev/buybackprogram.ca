import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Notes: a page of the site drawn from its server doc (see DocPage). */
export const Notes = (p: ScreenProps) => <DocPage {...p} />;
