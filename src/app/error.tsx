'use client';
import { ErrorRecover } from '@/lib/client-error/Recover';

// Any page that failed: reloads once by itself when a reload fixes it (an older deploy, a busy server), else the button.
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="mx-auto max-w-xl px-4 py-16 text-center [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:mb-3 [&_p]:mb-4 [&_button]:rounded-lg [&_button]:bg-amber [&_button]:px-5 [&_button]:py-2 [&_button]:font-semibold"><ErrorRecover error={error} reset={reset} /></main>;
}
