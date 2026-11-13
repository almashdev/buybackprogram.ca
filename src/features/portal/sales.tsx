import Link from 'next/link';
import { Badge, cad, when } from './ui';

export interface SaleRow { id: string; code: string; status: string; kind: string; title: string; quantity: number; offer_cents: number; final_cents: number | null; route: string | null; seller_name: string | null; owner_id: string | null; owner_name: string | null;
  created_at: string; updated_at: string; expires_at: string | null; received_at: string | null; next: string | null; lead_id: string | null }
export const STATUS: Record<string, string> = { requested: 'Draft offer', offered: 'Offer sent', accepted: 'Accepted', label_sent: 'Label sent', dropoff_booked: 'Drop-off booked', received: 'On the bench', inspected: 'Inspected', final_offer_sent: 'Final offer sent',
  final_offer_accepted: 'Final offer accepted', paid_out: 'Paid out', closed: 'Closed', declined: 'Declined', expired: 'Expired', return_due: 'Return due', returned: 'Returned', cancelled: 'Cancelled' };
const TONE: Record<string, 'ok' | 'warm' | 'bad' | 'muted'> = { paid_out: 'ok', closed: 'ok', inspected: 'ok', final_offer_accepted: 'ok', accepted: 'ok', offered: 'warm', final_offer_sent: 'warm', received: 'warm', return_due: 'bad', expired: 'muted', declined: 'muted', cancelled: 'muted' };
export const StatusBadge = ({ s }: { s: string }) => <Badge tone={TONE[s] ?? 'muted'}>{STATUS[s] ?? s}</Badge>;
export const saleCols = [
  { head: 'Sale', cell: (s: SaleRow) => <Link href={`/staff/sales/${s.id}`}>{s.code}</Link> },
  { head: 'Device', cell: (s: SaleRow) => s.title },
  { head: 'Seller', cell: (s: SaleRow) => s.seller_name ?? '' },
  { head: 'Amount', num: true, cell: (s: SaleRow) => cad(s.final_cents ?? s.offer_cents) },
  { head: 'Status', cell: (s: SaleRow) => <StatusBadge s={s.status} /> },
  { head: 'Next', cell: (s: SaleRow) => s.next ?? '' },
  { head: 'Updated', cell: (s: SaleRow) => when(s.updated_at) },
  { head: 'Sales owner', cell: (s: SaleRow) => s.owner_name ?? '' }
];
