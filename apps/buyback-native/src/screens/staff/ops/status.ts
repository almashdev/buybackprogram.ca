// The sale status words the website's portal uses (src/features/portal/sales.tsx), the same here.
export const STATUS: Record<string, string> = { requested: 'Draft offer', offered: 'Offer sent', accepted: 'Accepted', label_sent: 'Label sent', dropoff_booked: 'Drop-off booked', received: 'On the bench', inspected: 'Inspected', final_offer_sent: 'Final offer sent',
  final_offer_accepted: 'Final offer accepted', paid_out: 'Paid out', closed: 'Closed', declined: 'Declined', expired: 'Expired', return_due: 'Return due', returned: 'Returned', cancelled: 'Cancelled' };
export const statusWords = (s: string): string => STATUS[s] ?? s.replace(/_/g, ' ');
