import type { Portal } from '@almash/kit/native-app/PortalShell';
import { staffSalesPortals } from './staff-sales';
import { staffOpsPortals } from './staff-ops';

export const staffPortals: Portal[] = [...staffSalesPortals, ...staffOpsPortals];
