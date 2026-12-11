import { Test } from '../Test';
import type { ScreenProps } from '../types';

/** /test/[token]: the seller's phone check, opened by the link on the sale page. */
export function SellerSelfTest({ params }: ScreenProps) { return <Test initial={/^[0-9a-f]{32}$/.test(params.token ?? '') ? params.token! : null} />; }
