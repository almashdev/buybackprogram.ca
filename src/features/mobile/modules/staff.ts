import 'server-only';
import type { Handler } from '../registry';
import { staffSalesHandlers } from './staff-sales';
import { staffOpsHandlers } from './staff-ops';

export const staffHandlers: Handler[] = [...staffSalesHandlers, ...staffOpsHandlers];
