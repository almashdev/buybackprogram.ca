import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** Devices: a page of the site drawn from its server doc (see DocPage). */
export const Devices = (p: ScreenProps) => <DocPage {...p} find={{ label: 'Find your model', none: 'No model matches that. Ask us and a person replies with an offer.' }} />;
