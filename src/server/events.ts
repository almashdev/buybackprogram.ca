import 'server-only';
import { publicRead, rpc } from './db';

export interface EventRow { slug: string; title: string; summary: string; starts_at: string; ends_at: string; place_name: string; town: string; updated_at: string }
/** Published events that have not ended (cached, last good copy). eventsRead throws when nothing can be read (sitemap). */
export const eventsRead = () => publicRead('events', () => rpc<EventRow[]>('events_public'));
export const eventsList = () => eventsRead().catch(() => [] as EventRow[]);
