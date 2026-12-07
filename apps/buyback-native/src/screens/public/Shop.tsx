import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Shop: a page of the site drawn from its server doc (see DocPage). */
export const Shop = (p: ScreenProps) => <DocPage {...p} />;
