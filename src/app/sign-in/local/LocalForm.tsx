'use client';
import { useActionState } from 'react';
import { breakGlass } from '@/server/break-glass';

const input = { width: '100%', padding: '.65rem', borderRadius: 6, border: '1px solid #9CA3AF', color: '#0F1B2D', background: '#fff', marginBottom: '.75rem' } as const;
export function LocalForm() {
  const [state, action, pending] = useActionState(breakGlass, { message: '' });
  return (
    <form action={action}>
      <label htmlFor="bg-p" style={{ fontSize: '.85rem' }}>Password</label><input id="bg-p" name="password" type="password" autoComplete="current-password" required style={input} />
      <label htmlFor="bg-c" style={{ fontSize: '.85rem' }}>6-digit code</label><input id="bg-c" name="code" inputMode="numeric" autoComplete="one-time-code" required style={input} />
      <button disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} style={{ background: '#F59E0B', color: '#0F1B2D', fontWeight: 700, borderRadius: 6, padding: '.7rem 1.2rem', border: 0 }}>{pending ? 'Checking' : 'Sign in'}</button>
      {state.message ? <p role="alert" style={{ marginTop: '.75rem', color: '#FCD34D' }}>{state.message}</p> : null}
    </form>
  );
}
