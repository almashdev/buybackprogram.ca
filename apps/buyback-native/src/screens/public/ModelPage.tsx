import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** ModelPage: a page of the site drawn from its server doc (see DocPage). */
export const ModelPage = (p: ScreenProps) => <DocPage {...p} />;
