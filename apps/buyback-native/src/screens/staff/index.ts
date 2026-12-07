import type { ScreenComponent } from '../types';
import { salesScreens } from './sales';
import { opsScreens } from './ops';

export const staffScreens: Record<string, ScreenComponent> = { ...salesScreens, ...opsScreens };
