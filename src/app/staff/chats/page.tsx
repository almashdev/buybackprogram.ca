import { redirect } from 'next/navigation';
/** The chats are in the inbox (0174). */
export default function Chats(): never { redirect('/staff/inbox'); }
