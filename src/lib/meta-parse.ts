// Messenger, Instagram and WhatsApp webhook bodies to plain messages (pure, unit tested).
export type Channel = 'messenger' | 'instagram' | 'whatsapp';
export interface Inbound { channel: Channel; from: string; name: string | null; text: string; mid: string | null }
/** The text messages in one webhook delivery, from any of the three apps. Echoes of our own answers are skipped. */
export function parseMeta(body: unknown): Inbound[] {
  const b = body as { object?: string; entry?: Array<Record<string, unknown>> };
  const out: Inbound[] = [];
  for (const en of b.entry ?? []) {
    if (b.object === 'page' || b.object === 'instagram') {
      for (const m of (en.messaging as Array<{ sender?: { id?: string }; message?: { mid?: string; text?: string; is_echo?: boolean; attachments?: unknown[] } }> | undefined) ?? []) {
        if (!m.message || m.message.is_echo || !m.sender?.id) continue;
        out.push({ channel: b.object === 'page' ? 'messenger' : 'instagram', from: m.sender.id, name: null, text: m.message.text ?? '', mid: m.message.mid ?? null });
      }
    } else if (b.object === 'whatsapp_business_account') {
      for (const ch of (en.changes as Array<{ value?: { contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>; messages?: Array<{ id?: string; from?: string; type?: string; text?: { body?: string } }> } }> | undefined) ?? []) {
        for (const m of ch.value?.messages ?? []) {
          if (!m.from) continue;
          out.push({ channel: 'whatsapp', from: m.from, name: ch.value?.contacts?.find((c) => c.wa_id === m.from)?.profile?.name ?? null, text: m.type === 'text' ? m.text?.body ?? '' : '', mid: m.id ?? null });
        }
      }
    }
  }
  return out;
}

