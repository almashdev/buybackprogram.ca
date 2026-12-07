import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Blog: a page of the site drawn from its server doc (see DocPage). */
export const Blog = (p: ScreenProps) => <DocPage {...p} />;
