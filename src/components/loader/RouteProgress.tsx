'use client';
import { RouteProgress as KitProgress } from '@almash/kit/loader';
import { shapeFor } from './skeletons';

// The kit's tap feedback and page skeletons (REQ-078) with BuyBack's route map.
export function RouteProgress() { return <KitProgress shapeFor={shapeFor} />; }
