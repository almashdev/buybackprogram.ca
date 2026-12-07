import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Contact: a page of the site drawn from its server doc (see DocPage). */
export const Contact = (p: ScreenProps) => <DocPage {...p} />;
