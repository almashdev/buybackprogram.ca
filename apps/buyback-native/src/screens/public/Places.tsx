import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Places: a page of the site drawn from its server doc (see DocPage). */
export const Places = (p: ScreenProps) => <DocPage {...p} />;
