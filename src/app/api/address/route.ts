import { details, mapsReady, suggest } from '@/integrations/maps/places';
import { rpc } from '@/server/db';
import { allowed, clientKey } from '@/server/forms';

// Address help for forms: ?postal= gives the province and the town; ?town= suggests towns we serve; ?q= suggests
// street addresses and ?place= gives the parts of one (provider, inside the daily cap). Rate limited per connection.
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams, who = await clientKey();
  if (!(await allowed('address', who.key, 120, '1 hour'))) return Response.json({ error: 'slow down' }, { status: 429 });
  const session = (u.get('s') ?? '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 64) || 'none';
  const postal = u.get('postal'), town = u.get('town'), q = u.get('q'), place = u.get('place');
  if (postal) return Response.json(await rpc('address_parts', { p_postal: postal.slice(0, 10) }));
  if (town) return Response.json(await rpc('town_suggest', { p_q: town.slice(0, 60) }));
  if ((q && q.trim().length >= 4) || place) {
    if (!mapsReady() || !(await rpc<boolean>('maps_take'))) return Response.json({ paused: true, rows: [] });
    try { return Response.json(place ? { parts: await details(place.slice(0, 300), session) } : { rows: await suggest(q!.slice(0, 120), session) }); }
    catch { return Response.json({ paused: true, rows: [] }); }
  }
  return Response.json({ rows: [] });
}
