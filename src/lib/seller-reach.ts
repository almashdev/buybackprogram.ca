// Why staff can't text or email this seller from the sale page; null when they can. The database refuses the same cases (sale_text_send, sale_message_send).
export interface Reach { status: string; email: string | null; phone: string | null; seller_id: string | null }
const DONE = ['closed', 'declined', 'expired', 'returned', 'cancelled'];
/** Before the offer goes out, staff may add or correct the seller's details here; afterwards the seller does, in their account. */
export const contactOpen = (s: Reach): boolean => !s.seller_id && ['requested', 'expired', 'declined'].includes(s.status);
export const noEmail = (s: Reach): string | null => (s.email ? null : contactOpen(s) ? 'This seller has no email address yet. Add it below: an offer needs one.' : 'This seller has no email address on file.');
export const noText = (s: Reach): string | null =>
  DONE.includes(s.status) ? 'This sale is finished, so texts are off.' : s.phone ? null : 'This seller has no mobile number on file, so a text cannot be sent.';
