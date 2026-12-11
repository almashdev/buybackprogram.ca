import type { Portal } from '@almash/kit/native-app/PortalShell';
import { publicPortals } from './public';
import { sellerPortals } from './seller';
import { staffPortals } from './staff';
import { adminPortals } from './admin';

/** Portal roles: public (everyone), seller, sales, intake, finance, admin. An Admin sees every portal. */
export const PORTALS: Portal[] = [...publicPortals, ...sellerPortals, ...staffPortals, ...adminPortals];
