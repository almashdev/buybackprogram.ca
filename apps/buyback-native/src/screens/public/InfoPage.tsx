import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** InfoPage: a page of the site drawn from its server doc (see DocPage). */
export const InfoPage = (p: ScreenProps) => <DocPage {...p} />;
