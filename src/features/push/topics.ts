// Phone alerts: the topics and their words (ported in shape from the source platform's push topics; BuyBack's own
// list). No imports: the card and the unit tests share it. The database holds the same lists (app.push_topics_all).
export const CUSTOMER_TOPICS = ['offers', 'sale', 'payouts', 'messages'] as const;
export const STAFF_TOPICS = ['leads', 'sales', 'visitors', 'alerts'] as const;
const CUSTOMER: Record<string, [string, string]> = {
  offers: ['Offers', 'Your offer is ready, about to end, or a final offer needs your answer.'],
  sale: ['Your sale', 'Your label is ready, we received your device, your phone test results are in, or your ID check moved on.'],
  payouts: ['Payouts', 'Money sent to you, or a payout that needs new details.'],
  messages: ['Messages and account', 'A message from our team, or a security change on your account.']
};
const STAFF: Record<string, [string, string]> = {
  leads: ['New leads', 'A sell request came in and nobody has taken it.'],
  sales: ['Sales', 'A seller answered an offer, or a sale needs the next step.'],
  visitors: ['Hot visitors', 'A visitor on the site is very interested right now.'],
  alerts: ['Urgent alerts', 'Anything that cannot wait, and site health.']
};
export function topicLabel(role: 'customer' | 'staff', t: string): { label: string; hint: string } {
  const [label, hint] = (role === 'staff' ? STAFF : CUSTOMER)[t] ?? [t, ''];
  return { label, hint };
}
/** The channel Android shows the alerts under. */
export const ANDROID_CHANNEL = { id: 'alerts', name: 'BuyBack alerts', description: 'Offers, your sale, payouts and messages', importance: 4, visibility: 1, vibration: true };
