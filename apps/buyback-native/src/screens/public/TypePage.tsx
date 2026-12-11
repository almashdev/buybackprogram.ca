import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** TypePage: a page of the site drawn from its server doc (see DocPage). */
export const TypePage = (p: ScreenProps) => <DocPage {...p} />;
