import { redirect } from 'next/navigation';
/** Who waits for an answer stands on top of the inbox (0171). */
export default function Unanswered(): never { redirect('/staff/inbox'); }
