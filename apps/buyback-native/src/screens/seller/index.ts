import type { ScreenComponent } from '../types';
import { SellerAccount } from './SellerAccount';
import { SellerCall } from './SellerCall';
import { SellerEmails } from './SellerEmails';
import { SellerLink } from './SellerLink';
import { SellerPartner } from './SellerPartner';
import { SellerProfile } from './SellerProfile';
import { SellerRequest } from './SellerRequest';
import { SellerReview } from './SellerReview';
import { SellerRewards } from './SellerRewards';
import { SellerSale } from './SellerSale';
import { SellerSelfTest } from './SellerSelfTest';
import { SellerSlip } from './SellerSlip';
import { SellerUpdates } from './SellerUpdates';

/** Screen name (the file name in parity.json) to component, for the seller part of the site. */
export const sellerScreens: Record<string, ScreenComponent> = { SellerAccount, SellerProfile, SellerRewards, SellerUpdates, SellerEmails, SellerSale, SellerLink, SellerRequest, SellerCall, SellerReview, SellerSlip, SellerPartner, SellerSelfTest };
