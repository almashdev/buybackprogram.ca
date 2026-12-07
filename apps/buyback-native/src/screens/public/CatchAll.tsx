import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** CatchAll: a page of the site drawn from its server doc (see DocPage). */
export const CatchAll = (p: ScreenProps) => <DocPage {...p} />;
