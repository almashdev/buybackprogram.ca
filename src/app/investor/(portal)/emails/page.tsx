import { InvestorFrame } from '@almash/kit/investor/ui';
import { ChoiceForm } from '@/features/email-choices/ChoiceForm';
import { TITLE } from '@/features/email-choices/model';
import { readChoices } from '@/server/email-choices';
import { BUSINESS, requireInvestor } from '@/server/investor';

export const metadata = { title: 'Your emails', robots: { index: false, follow: false } };
export default async function InvestorEmails() {
  const { me } = await requireInvestor();
  const d = await readChoices(me.email, ['investor']);
  return <InvestorFrame business={BUSINESS} me={me} current="updates"><h1 className="lr-h1">{TITLE}</h1><p className="lr-muted">{`For ${me.email}.`}</p><div className="lr-card"><ChoiceForm who="investor" rows={d.groups[0]?.rows ?? []} /></div></InvestorFrame>;
}
