'use client';
import { useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UploadTray } from '@almash/kit/uploads/tray';
import { BugReportButton } from '@almash/kit/bug-report/button';
import { box, forget, type Side } from './boxes';

/** What is still on its way, on every page. `user` is the account's id, never an address; null when nobody is signed in. */
export function Tray({ side, user }: { side: Side; user: string | null }) {
  const router = useRouter();
  return <UploadTray box={box(side)} user={user} onSaved={() => router.refresh()} link={(href, text, c) => <Link href={href} className={c}>{text}</Link>} />;
}

/** Report a bug: its pictures go through the staff queue, so many go out while the person writes. */
export const ReportBug = ({ portal }: { portal: 'admin' | 'staff' }) => <BugReportButton uploads={box('staff')} portal={portal} mineHref="/staff/bug-reports" buttonClass="pb" primaryClass="pb pb--primary" />;

/** A Sign out button that takes the person's waiting photos off this device first. */
export function SignOutForm({ sides, action, style, children }: { sides: Side[]; action: string | (() => Promise<void>); style?: React.CSSProperties; children: ReactNode }) {
  const wiped = useRef(false);
  return (
    <form action={action} method={typeof action === 'string' ? 'post' : undefined} style={style} onSubmit={(e) => {
      if (wiped.current) return;
      e.preventDefault();
      const f = e.currentTarget;
      void forget(...sides).then(() => { wiped.current = true; f.requestSubmit(); });
    }}>{children}</form>
  );
}
