'use client';
import { useActionState } from 'react';
import { decideRewrite } from './actions';

export function Decide({ id }: { id: string }) {
  const [state, action, pending] = useActionState(decideRewrite, { message: '' });
  return (
    <form action={action} className="pf pf--inline">
      <input type="hidden" name="id" value={id} />
      <span className="pf__end"><button name="approve" value="true" className="pb pb--ghost" disabled={pending}>Approve</button> <button name="approve" value="false" className="pb pb--ghost" disabled={pending}>Reject</button>
        {state.message ? <span role="status" className="pm">{state.message}</span> : null}</span>
    </form>
  );
}
