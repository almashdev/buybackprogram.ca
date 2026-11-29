'use client';
import { useActionState } from 'react';
import { callLead } from './call-action';

/** Call on the shared line: opens the call in the hub's browser phone. Greet with your own name. */
export function CallButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(callLead, { message: '' });
  return (
    <form action={action} className="pf pf--inline" data-testid="call-shared-line">
      <input type="hidden" name="id" value={id} />
      <span className="pf__end"><button className="pb pb--ghost" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined}>{pending ? 'Opening' : 'Call'}</button>
        {state.message ? <span role="alert" className="pf__err">{state.message}</span> : null}</span>
    </form>
  );
}
