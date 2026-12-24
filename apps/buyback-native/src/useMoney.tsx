import { useCallback, useRef, useState, type ReactNode } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { api } from './session';
import type { Answer } from './api';
import { elevation } from './elevate';
import { Button, Field, Note, P, Sheet } from './ui';

// Money out in the app: Face ID or fingerprint first, then the code from the person's authenticator, then the money request
// with the five minute token. `run` answers like api.post; the screen that calls it wraps itself in <OverSheets node={sheet}>, so the code can be typed over an open form.
const cancelled = (): Answer<never> => ({ ok: false, code: 'refused', error: 'Not sent. You cancelled.' });

async function phoneGate(): Promise<string | null> {
  if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) return 'Turn on Face ID, a fingerprint or a screen lock on this phone to send money.';
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm to send money', fallbackLabel: 'Use passcode' });
  return r.success ? null : 'Not sent. Face ID or fingerprint did not confirm.';
}

export function useMoney(): { run: <T = Record<string, unknown>>(path: string, body: unknown) => Promise<Answer<T>>; sheet: ReactNode } {
  const [open, setOpen] = useState(false); const [code, setCode] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const wait = useRef<{ done: (a: Answer<never>) => void; retry: () => Promise<Answer<never>> } | null>(null);
  const close = () => { setOpen(false); setCode(''); setErr(null); };
  const run = useCallback(async <T,>(path: string, body: unknown): Promise<Answer<T>> => {
    const go = () => elevation.send<T>(api, path, body);
    let r = await go();
    if (!r.need) return r.answer;
    const no = await phoneGate();
    if (no) return { ok: false, code: 'refused', error: no };
    return new Promise<Answer<T>>((res) => {
      wait.current = { done: res as (a: Answer<never>) => void, retry: async () => { const x = await go(); return x.need ? { ok: false, code: 'auth', error: 'Confirm again to send.' } : (x.answer as Answer<never>); } };
      setOpen(true);
    });
  }, []);
  const submit = async () => {
    setBusy(true); setErr(null);
    const x = await elevation.exchange(api, code);
    if (!x.ok) { setBusy(false); setErr(x.error); return; }
    const w = wait.current; const a = w ? await w.retry() : cancelled();
    setBusy(false); wait.current = null; close(); w?.done(a);
  };
  const cancel = () => { const w = wait.current; wait.current = null; close(); w?.done(cancelled()); };
  const sheet = (
    <Sheet open={open} onClose={cancel} title="Confirm to send money">
      <P quiet>Type the 6-digit code from your authenticator app. It works for the next 5 minutes of money actions.</P>
      <Field label="Authenticator code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoCorrect={false} autoCapitalize="none" maxLength={6} />
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title="Confirm and send" busy={busy} disabled={code.length !== 6} onPress={submit} />
      <Button title="Cancel" kind="quiet" onPress={cancel} />
    </Sheet>
  );
  return { run, sheet };
}
