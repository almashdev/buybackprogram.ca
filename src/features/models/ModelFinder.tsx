'use client';
import { useEffect, useRef, useState } from 'react';
import { filterGroups, type ModelGroup } from './groups';

// A filter box that works as you type, jump links to each device type, and compact cards. All of it is in the server's HTML; the
// box only hides what does not match. Plain links (no prefetch), as the page can hold more than a hundred.
export interface FinderWords { label: string; placeholder: string; jump: string; none: string; askLabel: string; askHref: string; count: (n: number) => string }
const EN: FinderWords = { label: 'Find your model', placeholder: 'iPhone 15 or S24', jump: 'Device types', none: 'No model matches that.', askLabel: 'Ask us about your device', askHref: '/#get-offer', count: (n) => (n === 1 ? '1 model' : `${n} models`) };
const FR: FinderWords = { label: 'Trouvez votre modèle', placeholder: 'iPhone 15 ou S24', jump: 'Types d’appareils', none: 'Aucun modèle ne correspond.', askLabel: 'Écrivez-nous (en anglais)', askHref: '/#get-offer', count: (n) => (n <= 1 ? `${n} modèle` : `${n} modèles`) };
const h2 = 'font-[var(--font-clash)] text-navy text-2xl font-semibold';

export function ModelFinder({ groups, lang = 'en' }: { groups: ModelGroup[]; lang?: 'en' | 'fr' }) {
  const [typed, setTyped] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (box.current?.value) setTyped(box.current.value); }, []); // words typed while a slow phone was still loading the page
  const w = lang === 'fr' ? FR : EN;
  const shown = filterGroups(groups, typed); const total = shown.reduce((n, g) => n + g.models.length, 0);
  return (
    <div className="mb-12">
      <div className="max-w-[35rem]" role="search"><label htmlFor="find-model" className="block font-semibold text-navy mb-2">{w.label}</label>
        <input ref={box} id="find-model" type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={w.placeholder} autoComplete="off" enterKeyHint="search" className="w-full px-4 py-3 rounded-lg border border-[#6B7280] bg-card text-navy text-base focus:outline-none focus:ring-2 focus:ring-amber" />
        <p className="text-sm text-grey-text mt-2" role="status">{w.count(total)}</p></div>
      {groups.length < 2 ? <div className="mb-6" /> : <nav aria-label={w.jump} className="mt-4 mb-8"><ul className="flex flex-wrap gap-2">{shown.map((g) => <li key={g.id}><a href={`#${g.id}`} className="inline-flex items-center min-h-11 px-4 rounded-full border border-border bg-card text-navy text-sm font-medium hover:border-amber">{g.title}</a></li>)}</ul></nav>}
      {shown.map((g) => (
        <section key={g.id} id={g.id} aria-labelledby={`h-${g.id}`} className="mb-10"><h2 id={`h-${g.id}`} className={`${h2} mb-4`}>{g.title}</h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3">{g.models.map((m) => <li key={m.name}>{m.href
            ? <a href={m.href} className="flex items-center justify-between gap-3 h-full min-h-12 rounded-lg border border-border bg-card px-4 py-2.5 hover:border-amber"><span className="min-w-0 text-navy font-medium">{m.name}</span><span className={`shrink-0 text-sm ${/\d/.test(m.note ?? '') ? 'font-semibold text-navy' : 'text-grey-text'}`}>{m.note}</span></a>
            : <div className="h-full rounded-lg border border-border bg-card px-4 pt-3 pb-1"><p className="flex items-baseline justify-between gap-3"><span className="min-w-0 text-navy font-medium">{m.name}</span><span className="shrink-0 text-sm font-semibold text-navy">{m.note}</span></p>
                <p className="flex flex-wrap gap-x-5 text-sm">{m.links?.map((l) => <a key={l.href} href={l.href} className="inline-flex items-center min-h-10 underline text-navy hover:text-amber-ink">{l.label}<span className="sr-only"> {m.name}</span></a>)}</p></div>}</li>)}</ul></section>))}
      {total ? null : <p className="rounded-lg border border-border bg-card p-5 text-navy">{w.none} <a className="underline" href={w.askHref}>{w.askLabel}</a></p>}
    </div>
  );
}
