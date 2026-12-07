import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Events: a page of the site drawn from its server doc (see DocPage). */
export const Events = (p: ScreenProps) => <DocPage {...p} />;
