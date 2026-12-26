import type { SignWords } from '@almash/kit/sign-docs';

/** The words of BuyBack Program for the kit's documents to sign. */
export const SIGN_WORDS: SignWords = { brand: 'BuyBack Program', find: 'a seller, a business or a partner', party: { seller: 'Seller', business: 'Business', partner: 'Partner' }, timeZone: 'America/Toronto', base: '/staff/documents', api: '/api/staff/sign-doc' };
