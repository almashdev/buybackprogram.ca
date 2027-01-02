import Link from 'next/link';
import { InvestorDashboard, InvestorFrame } from '@almash/kit/investor/ui';
import { BUSINESS, investorFeedItems, readLibrary, requireInvestor } from '@/server/investor';

export default async function InvestorHome() {
  const { me, cookie } = await requireInvestor();
  const library = await readLibrary(cookie);
  return <InvestorFrame business={BUSINESS} me={me} current="home"><InvestorDashboard business={BUSINESS} me={me} library={library} feed={investorFeedItems()} /><p className="lr-small"><Link href="/investor/emails">Choose your emails</Link></p></InvestorFrame>;
}
