// The sales of one request (0179): several when an earlier one ended without a purchase. The database decides again
// (app.sale_over, app.lead_offer_again); the website and the app show the same. Pure (unit tested).
export const SALE_OVER = ['cancelled', 'declined', 'expired', 'returned'];
export interface LeadSale { id: string; code: string; status: string; lead?: boolean }
/** The sales of this request, newest first, out of all the sales of the person. */
export const ownSales = <T extends LeadSale>(sales: T[] | null | undefined): T[] => (sales ?? []).filter((x) => x.lead);
/** An offer can be made: on an open lead without a sale, or when every sale of the request is over (the lead opens again by itself). */
export const mayOffer = (status: string, own: LeadSale[]): boolean => own.length ? status !== 'spam' && own.every((x) => SALE_OVER.includes(x.status)) : !['won', 'lost', 'spam'].includes(status);
/** An ended offer is opened again only when the request has no newer or open one. */
export const mayReopen = (others: Array<{ status: string; newer: boolean }> | null | undefined): boolean => !(others ?? []).some((o) => o.newer || !SALE_OVER.includes(o.status));
/** A new signature can be asked for from acceptance until the payout. */
export const maySignAgain = (role: string, s: { status: string; signed: unknown; sign_again?: unknown }): boolean => ['admin', 'sales', 'finance'].includes(role) && !!(s.signed || s.sign_again) && ['accepted', 'label_sent', 'dropoff_booked', 'received', 'inspected', 'final_offer_sent', 'final_offer_accepted'].includes(s.status);
