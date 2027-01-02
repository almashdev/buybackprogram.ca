import { api } from '../../session';
import { H1, Reveal, Screen } from '../../ui';
import { EmailChoices, type ChoicesVM } from '../EmailChoices';
import type { ScreenProps } from '../types';
import { Gate } from './Gate';

const load = () => api.get<ChoicesVM>('seller', '/seller/emails');
/** /account/emails: which emails and texts the seller gets. */
export function SellerEmails({ path }: ScreenProps) {
  return <Gate path={path}><Screen><Reveal><H1>Choose your emails and texts</H1></Reveal><EmailChoices load={load} save={(choices) => api.post<ChoicesVM>('seller', '/seller/emails', { choices })} /></Screen></Gate>;
}
