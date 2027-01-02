import { notFound, redirect } from 'next/navigation';
/** One chat is a conversation in the inbox (0171). Alerts and emails name it by this address. */
export default async function ChatPage({ params }: { params: Promise<{ id: string }> }): Promise<never> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  redirect(`/staff/inbox?c=chat:${id}`);
}
