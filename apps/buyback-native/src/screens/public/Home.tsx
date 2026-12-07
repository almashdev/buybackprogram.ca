import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Home: a page of the site drawn from its server doc (see DocPage). */
export const Home = (p: ScreenProps) => <DocPage {...p} />;
