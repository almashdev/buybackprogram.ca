import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Business: a page of the site drawn from its server doc (see DocPage). */
export const Business = (p: ScreenProps) => <DocPage {...p} />;
