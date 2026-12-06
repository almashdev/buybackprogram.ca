import 'server-only';
import { buildPass, walletReady as ready } from '@almash/kit/wallet';
import { env } from '@/lib/env';

// An Apple Wallet pass for an accepted sale. Signing needs BuyBack's own Pass Type ID certificate from the Apple Developer
// account; until the five WALLET_* values are set, walletReady() is false and the button is hidden. The pass carries no
// price: it shows the device, where the sale stands and the drop-off day.
export const walletReady = (): boolean => ready(env.wallet);

export interface PassSale { code: string; title: string; dropoff_at: string | null }
export async function salePass(s: PassSale, statusLabel: string, saleUrl: string): Promise<Uint8Array> {
  return buildPass(env.wallet, {
    serial: s.code, organization: 'BuyBack Program', description: `BuyBack Program sale ${s.code}`,
    primary: { label: 'DEVICE', value: s.title },
    secondary: [{ key: 'status', label: 'STATUS', value: statusLabel }, ...(s.dropoff_at ? [{ key: 'dropoff', label: 'DROP-OFF', value: s.dropoff_at, date: true }] : [])],
    auxiliary: [{ key: 'code', label: 'SALE', value: s.code }],
    back: [{ key: 'manage', label: 'Your sale', value: saleUrl }],
    colors: { foreground: 'rgb(255, 255, 255)', background: 'rgb(15, 27, 45)', label: 'rgb(252, 211, 77)' }
  });
}
