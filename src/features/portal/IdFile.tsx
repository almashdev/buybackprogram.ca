'use client';
import { useEffect, useRef, useState } from 'react';

// A private file behind a permission check: a picture is shown, served as it is; anything else (a PDF) is a link.
export function IdFile({ id }: { id: string }) {
  const [plain, setPlain] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // the picture may have failed before this code ran
  useEffect(() => { const t = setTimeout(() => { if (img.current?.complete && !img.current.naturalWidth) setPlain(true); }, 0); return () => clearTimeout(t); }, []);
  if (plain) return <p><a className="pb" href={`/files/${id}`} target="_blank" rel="noopener">Open the ID file (PDF)</a></p>;
  // eslint-disable-next-line @next/next/no-img-element
  return <a href={`/files/${id}`} target="_blank" rel="noopener"><img ref={img} src={`/files/${id}`} alt="The uploaded ID" onError={() => setPlain(true)} style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid var(--p-line)' }} /></a>;
}
