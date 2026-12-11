import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Compare: a page of the site drawn from its server doc (see DocPage). */
export const Compare = (p: ScreenProps) => <DocPage {...p} />;
