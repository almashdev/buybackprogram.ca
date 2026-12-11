import { useMe } from '../../auth';
import { useNav } from '../../nav';
import type { ScreenProps } from '../types';
import { InvestorSignInView } from './InvestorGate';

export default function InvestorSignIn({ query }: ScreenProps) {
  const { refresh } = useMe(); const { back } = useNav();
  return <InvestorSignInView prefill={query.link} onDone={() => { refresh(); back(); }} />;
}
