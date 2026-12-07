import { useMe } from '../../auth';
import { useNav } from '../../nav';
import { InvestorSignInView } from './InvestorGate';

export default function InvestorSignIn() {
  const { refresh } = useMe(); const { back } = useNav();
  return <InvestorSignInView onDone={() => { refresh(); back(); }} />;
}
