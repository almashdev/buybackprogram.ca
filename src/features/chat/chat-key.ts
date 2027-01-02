/** The key of the chat on this device. It goes when its person signs out, so the next person here starts a chat of their own. */
export const CHAT_KEY = 'bb_chat';
const ENDED = 'bb-chat-ended';
export function endChat(): void {
  try { localStorage.removeItem(CHAT_KEY); localStorage.setItem(ENDED, String(Date.now())); localStorage.removeItem(ENDED); } catch { /* private mode */ }
  window.dispatchEvent(new Event(ENDED));
}
export function onChatEnd(run: () => void): () => void {
  const other = (e: StorageEvent) => { if (e.key === ENDED && e.newValue) run(); };
  window.addEventListener(ENDED, run); window.addEventListener('storage', other);
  return () => { window.removeEventListener(ENDED, run); window.removeEventListener('storage', other); };
}
