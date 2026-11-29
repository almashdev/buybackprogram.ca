import 'server-only';

// Street address suggestions (Google Places API, new). Needs GOOGLE_MAPS_KEY on the server; every call is counted
// against the daily cap first (app.maps_take), so at the cap the form keeps working from the postal code alone.
const KEY = () => (process.env.GOOGLE_MAPS_KEY ?? '').trim();
export const mapsReady = () => !!KEY();
export interface Suggestion { id: string; text: string }
export interface Parts { line1: string; city: string; province: string; postal: string }
export async function suggest(q: string, session: string): Promise<Suggestion[]> {
  const r = await fetch('https://places.googleapis.com/v1/places:autocomplete', { method: 'POST', signal: AbortSignal.timeout(5000),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY() }, body: JSON.stringify({ input: q, includedRegionCodes: ['ca'], includedPrimaryTypes: ['street_address', 'premise', 'subpremise'], sessionToken: session }) });
  if (!r.ok) throw new Error(`places ${r.status}`);
  const j = (await r.json()) as { suggestions?: Array<{ placePrediction?: { placeId?: string; text?: { text?: string } } }> };
  return (j.suggestions ?? []).flatMap((s) => (s.placePrediction?.placeId ? [{ id: s.placePrediction.placeId, text: s.placePrediction.text?.text ?? '' }] : [])).slice(0, 5);
}
export async function details(id: string, session: string): Promise<Parts> {
  const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}?sessionToken=${encodeURIComponent(session)}`, { signal: AbortSignal.timeout(5000),
    headers: { 'x-goog-api-key': KEY(), 'x-goog-fieldmask': 'addressComponents' } });
  if (!r.ok) throw new Error(`places ${r.status}`);
  const c = ((await r.json()) as { addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }> }).addressComponents ?? [];
  const g = (t: string, short = false) => { const x = c.find((a) => a.types?.includes(t)); return (short ? x?.shortText : x?.longText) ?? ''; };
  return { line1: [g('subpremise') && `${g('subpremise')}-`, g('street_number'), g('route')].filter(Boolean).join(' ').replace('- ', '-'), city: g('locality') || g('postal_town') || g('administrative_area_level_3'),
    province: g('administrative_area_level_1', true), postal: g('postal_code') };
}
