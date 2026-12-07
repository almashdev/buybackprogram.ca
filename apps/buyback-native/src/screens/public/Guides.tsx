import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Guides: a page of the site drawn from its server doc (see DocPage). */
export const Guides = (p: ScreenProps) => <DocPage {...p} />;
