'use client';
import { useEffect, useRef } from 'react';

/** The menu of a phone and a tablet. It closes on a tap outside, on Escape, and when a link in it is followed. */
export function PhoneMenu({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const shut = (e: Event) => {
      const d = box.current;
      if (d?.open && (e instanceof KeyboardEvent ? e.key === 'Escape' : !d.contains(e.target as Node))) d.open = false;
    };
    document.addEventListener('pointerdown', shut); document.addEventListener('keydown', shut);
    return () => { document.removeEventListener('pointerdown', shut); document.removeEventListener('keydown', shut); };
  }, []);
  return (
    <details ref={box} className="phone-menu xl:hidden relative" onClick={(e) => { if ((e.target as HTMLElement).closest('a') && box.current) box.current.open = false; }}>
      <summary className="list-none text-white p-2 min-h-11 flex items-center cursor-pointer font-semibold text-[length:min(1rem,22px)]" aria-label="Menu">Menu</summary>
      {children}
    </details>
  );
}
