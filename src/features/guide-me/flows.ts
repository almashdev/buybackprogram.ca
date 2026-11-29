// Guide me in BuyBack (0063; kit guide-me, as the Almash site has it): one step file a workflow (flows/*.json). The steps
// name data-guide="..." elements on the live screens; flows.test.ts checks every name is there. docs/guide-me-coverage.md
// lists the coverage.
import type { Flow } from '@almash/kit/guide-me';
import makeOffer from './flows/bb-make-offer.json';
import receiveDevice from './flows/bb-receive-device.json';
import reportBug from './flows/bb-report-bug.json';
import sellerSale from './flows/bb-seller-sale.json';

export const FLOWS: Flow[] = [makeOffer, receiveDevice, reportBug, sellerSale] as Flow[];
