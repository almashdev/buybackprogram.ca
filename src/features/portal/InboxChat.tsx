'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { askInbox } from '@almash/kit/inbox/Inbox';
import { ActForm } from './Act';

/** Over the open conversation (below it, a long list would push it off the screen): close its chat, which sends the visitor the transcript. The kit's inbox keeps what is open in the address (?c=). */
export function InboxChat() {
  const c = useSearchParams().get('c'), [open, setOpen] = useState<{ c: string; chats: string[] } | null>(null);
  useEffect(() => {
    if (!c) return;
    let on = true;
    const look = async () => { if (document.hidden) return; const r = await askInbox('/api/staff/inbox', { action: 'read', what: 'thread', c }); if (on && r.ok) setOpen({ c, chats: (r.data as { chats?: string[] }).chats ?? [] }); };
    void look(); const t = setInterval(look, 20_000);
    return () => { on = false; clearInterval(t); };
  }, [c]);
  if (!c || open?.c !== c || !open.chats.length) return null;
  return <div className="inbox-chat">{open.chats.map((id) => <ActForm key={id} call="staff_do" name="chat_close" hidden={{ id }} label="Close the chat" done="Closed. The visitor gets the transcript when they gave an email." />)}</div>;
}
