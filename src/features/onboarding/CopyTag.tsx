'use client';
import { useState } from 'react';

/** The member tag, pre-written, with a copy button (the Work chats step); also a key shown once on My account. */
export function CopyTag({ tag, label = 'Copy the tag' }: { tag: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <span style={{ display: 'inline-flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <code style={{ background: 'var(--p-wash)', padding: '.2rem .5rem', borderRadius: 6 }}>{tag}</code>
      <button type="button" className="pb" onClick={() => { void navigator.clipboard?.writeText(tag).then(() => setDone(true), () => setDone(false)); }}>{done ? 'Copied' : label}</button>
    </span>
  );
}
