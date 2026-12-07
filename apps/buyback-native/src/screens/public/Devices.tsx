import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Devices: a page of the site drawn from its server doc (see DocPage). */
export const Devices = (p: ScreenProps) => <DocPage {...p} />;
