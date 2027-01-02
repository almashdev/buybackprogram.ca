import { useEffect, useState } from 'react';
import { api } from '../../session';
import { H1, Reveal, Screen, Skeleton } from '../../ui';
import { EmailChoices, type ChoicesVM } from '../EmailChoices';
import { InvestorSignInView } from './InvestorGate';
import { getInvestorToken } from './investorSession';

const load = async () => api.post<ChoicesVM>('public', '/investor/emails', { token: await getInvestorToken() });
const save = async (choices: unknown) => api.post<ChoicesVM>('public', '/investor/emails/save', { token: await getInvestorToken(), choices });
/** /investor/emails: which emails the investor gets, or the sign-in when there is no session. */
export default function InvestorEmails() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => { getInvestorToken().then(setToken); }, []);
  if (token === undefined) return <Screen><Skeleton lines={4} /></Screen>;
  if (!token) return <InvestorSignInView onDone={() => { getInvestorToken().then(setToken); }} />;
  return <Screen><Reveal><H1>Choose your emails</H1></Reveal><EmailChoices load={load} save={save} /></Screen>;
}
