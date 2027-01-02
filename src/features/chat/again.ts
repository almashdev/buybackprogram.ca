import { saidAlready, type Turn } from '@almash/kit/chat';

interface Line { sender: 'visitor' | 'bot' | 'staff'; body: string }
/** The conversation before the message in hand, as the kit reads it. */
export const turnsBefore = (lines: readonly Line[]): Turn[] => {
  const end = lines.at(-1)?.sender === 'visitor' ? -1 : undefined;
  return lines.slice(0, end).map((m) => ({ sender: m.sender === 'bot' ? 'ai' : m.sender, body: m.body }));
};
/** An answer we have just given is no answer: the next step takes the question (REQ-150). */
export const notAgain = (history: Turn[], answer: string): string => (answer !== 'NO_ANSWER' && saidAlready(history, answer) ? 'NO_ANSWER' : answer);
