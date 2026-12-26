// The pages that open with no signal once they were opened before (REQ-112, kit native-app/saved). Pure, for the test.
// Never here: payout details, notices and rewards (they carry bonus codes), sign-in, live chat, a sale opened by its private link, investors, and every staff and
// Admin page (other people's details).
export const KEEP: RegExp[] = [
  /^\/(catalogue|public\/site)$/, /^\/page\?path=(?!%2F(certificate|p)%2F)/,
  // my own sales: where each one stands and what happens next
  /^\/seller\/home$/, /^\/seller\/sales\/[^/?]+$/
];
/** A copy of a sale holds no private link (`link` and `open` carry the sale's key), nothing to sign, no price to answer, no ID
 *  card, no messages and no bonus code. The page leaves those parts out by itself. */
export const STRIP = /^(link|open|accept|final|tip|id_card|messages|price_signed|codes)$/;
