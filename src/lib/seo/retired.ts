import { loadWorldPlaces } from '@almash/kit/world-places';
import { retiredPlaces } from '@almash/kit/src/seo/removed-pages.ts';
import { DIR, placeIndex, sameTown } from './world.ts';

// REQ-029 + the removed-page rule (kit removed-pages, platform REQ-101): BuyBack serves every country, every state or province
// and every Canadian city. A neighbourhood, a foreign city or a foreign neighbourhood answers one permanent redirect to its nearest
// served place; a place with no served parent goes to Canada.
let retired: ((slug: string) => string | null) | null = null;
export const retiredSlug = (slug: string): string | null => sameTown(slug) ?? (retired ??= retiredPlaces(loadWorldPlaces(DIR).all(), (p) => placeIndex().bySlug.has(p.slug), 'canada'))(slug);
