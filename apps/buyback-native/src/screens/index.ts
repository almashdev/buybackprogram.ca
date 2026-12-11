import type { ScreenComponent } from './types';
import { publicScreens } from './public';
import { sellerScreens } from './seller';
import { staffScreens } from './staff';
import { adminScreens } from './admin';

export const SCREENS: Record<string, ScreenComponent> = { ...publicScreens, ...sellerScreens, ...staffScreens, ...adminScreens };
