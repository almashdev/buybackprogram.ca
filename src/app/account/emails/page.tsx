import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { ChoiceForm } from '@/features/email-choices/ChoiceForm';
import { TITLE } from '@/features/email-choices/model';
import { readChoices } from '@/server/email-choices';
import { requireSeller } from '@/server/seller';

// The seller (or the business seller) chooses which emails and texts they get (0180). What a sale, money, security or the law needs always comes.
export default async function SellerEmails() {
  const me = await requireSeller('/account/emails');
  const d = await readChoices(me.email, ['seller']);
  return (
    <Page offers={false} title={TITLE} trail={[['Home', '/'], ['Your account', '/account'], ['Emails and texts']]}>
      <div className="max-w-[47.5rem] space-y-4">
        <p className="text-grey-text">{`For ${me.email}. Everything we send about a sale is also in `}<Link className="underline text-navy" href="/account/updates">your updates</Link>{'. Alerts on your phone are in '}<Link className="underline text-navy" href="/account/profile">Payout details and password</Link>.</p>
        <ChoiceForm who="seller" rows={d.groups[0]?.rows ?? []} />
      </div>
    </Page>
  );
}
