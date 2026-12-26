'use client';
import { useRef, useState } from 'react';

// Fills the address parts for the person: the province and town from the postal code, and, while the provider's
// daily cap allows, street suggestions that fill every part. Fields keep what was typed; nothing is overwritten that
// the person filled in, except by a suggestion they picked.
type Form = HTMLFormElement & Record<string, HTMLInputElement | HTMLSelectElement>;
const set = (f: Form, name: string, v: string, force = false) => { const el = f.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null; if (el && v && (force || !el.value || el.tagName === 'SELECT')) el.value = v; };
export function usePostalFill() {
  return async (e: React.FocusEvent<HTMLInputElement>) => {
    const f = e.currentTarget.form as Form | null, v = e.currentTarget.value;
    if (!f || !/^[A-Za-z]\d[A-Za-z] ?\d[A-Za-z]\d$/.test(v.trim())) return;
    const r = (await (await fetch(`/api/address?postal=${encodeURIComponent(v)}`).catch(() => null))?.json().catch(() => null)) as { postal?: string; province?: string; city?: string } | null;
    if (!r) return;
    set(f, 'postal', r.postal ?? '', true); set(f, 'province', r.province ?? ''); set(f, 'city', r.city ?? '');
  };
}
export function StreetInput({ id, className, maxLength, defaultValue }: { id: string; className: string; maxLength: number; defaultValue?: string }) {
  const [rows, setRows] = useState<Array<{ id: string; text: string }>>([]);
  const session = useRef<string>('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  return (
    <>
      <input id={id} name="line1" defaultValue={defaultValue} className={className} autoComplete="address-line1" maxLength={maxLength} list={`${id}-list`} onChange={(e) => {
        const v = e.currentTarget.value, f = e.currentTarget.form as Form | null, hit = rows.find((r) => r.text === v);
        if (hit && f) { void fetch(`/api/address?place=${encodeURIComponent(hit.id)}&s=${session.current}`).then((r) => r.json()).then((j: { parts?: Record<string, string> }) => {
          if (j.parts) { set(f, 'line1', j.parts.line1 ?? '', true); set(f, 'city', j.parts.city ?? '', true); set(f, 'province', j.parts.province ?? ''); set(f, 'postal', j.parts.postal ?? '', true); }
          session.current = ''; }).catch(() => undefined); return; }
        if (timer.current) clearTimeout(timer.current);
        if (v.trim().length < 4) return;
        session.current ||= crypto.randomUUID();
        timer.current = setTimeout(() => { void fetch(`/api/address?q=${encodeURIComponent(v)}&s=${session.current}`).then((r) => r.json()).then((j: { rows?: Array<{ id: string; text: string }> }) => setRows(j.rows ?? [])).catch(() => undefined); }, 350);
      }} />
      <datalist id={`${id}-list`}>{rows.map((r) => <option key={r.id} value={r.text} />)}</datalist>
    </>
  );
}
