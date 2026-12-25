'use client';
import { lineDetail, type QuoteList } from '@/lib/quote-list';

export const cash = (cents: number) => `$${Math.round(cents / 100).toLocaleString('en-CA')}`;
// The quote as a list: each device with its own price, the total, and Change and Remove. Used on the dark quote card.
export function ListPanel({ list, busy, onChange, onRemove }: { list: QuoteList; busy: boolean; onChange: (i: number) => void; onRemove: (i: number) => void }) {
  return (
    <ul className="text-left divide-y divide-white/15 border-y border-white/15" aria-label="Devices in your quote">
      {list.lines.map((l, i) => (
        <li key={l.quote_id ?? `${l.model}-${l.storage}-${l.condition}-${i}`} className="py-3 flex flex-wrap justify-between gap-x-4">
          <div className="min-w-0 flex-[1_1_9rem]"><p className="font-semibold text-white">{l.model_name}{l.quantity > 1 ? ` x ${l.quantity}` : ''}</p><p className="text-white/70 text-sm">{lineDetail(l)}</p></div>
          <div className="ml-auto text-right">{l.unit_price_cents ? <><p className="font-semibold text-amber">{cash(l.unit_price_cents * l.quantity)}</p>{l.quantity > 1 ? <p className="text-white/70 text-sm">{cash(l.unit_price_cents)} each</p> : null}</> : <p className="font-semibold text-white">Ask us</p>}</div>
          <div className="w-full flex flex-wrap gap-x-5 text-sm">
            <button type="button" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={() => onChange(i)} aria-label={`Change ${l.model_name}, ${lineDetail(l)}`} className="underline text-white/90 py-2">Change</button>
            <button type="button" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} onClick={() => onRemove(i)} aria-label={`Remove ${l.model_name}, ${lineDetail(l)}`} className="underline text-white/90 py-2">Remove</button></div>
        </li>))}
    </ul>
  );
}
