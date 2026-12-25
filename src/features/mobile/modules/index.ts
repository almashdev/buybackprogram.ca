import 'server-only';
import type { Handler } from '../registry';
import { publicHandlers } from './public';
import { sellerHandlers } from './seller';
import { staffHandlers } from './staff';
import { adminHandlers } from './admin';
import { glanceHandlers } from './glance';

// One list of every module's routes. A slice owns its own file and never edits another slice's.
export const HANDLERS: readonly Handler[] = [...publicHandlers, ...sellerHandlers, ...staffHandlers, ...adminHandlers, ...glanceHandlers];
