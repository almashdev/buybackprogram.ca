import { DocPage } from './DocPage';
import type { ScreenProps } from '../types';

/** French: a page of the site drawn from its server doc (see DocPage). */
export const French = (p: ScreenProps) => <DocPage {...p} find={p.path === '/fr' ? { label: 'Trouvez votre modèle', none: 'Aucun modèle ne correspond.' } : undefined} />;
