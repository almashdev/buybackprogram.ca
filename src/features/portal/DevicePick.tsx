'use client';
import { useState } from 'react';
import type { Catalogue } from '@/server/site';

/** Type, model, storage and condition as lists for a staff form: only what the price table holds, never a typed address. */
export function DevicePick({ types, conditions, id }: { types: Catalogue['types']; conditions: Catalogue['conditions']; id: string }) {
  const [type, setType] = useState(types[0]?.id ?? ''), [slug, setSlug] = useState('');
  const models = types.find((t) => t.id === type)?.models ?? [], m = models.find((x) => x.slug === slug), sizes = m ? (m.storages.length ? m.storages : m.sizes ?? []) : [];
  return (
    <>
      <label className="pl" htmlFor={`${id}-t`}>Device type</label><select id={`${id}-t`} className="pi" value={type} onChange={(e) => { setType(e.target.value); setSlug(''); }}>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      <label className="pl" htmlFor={`${id}-m`}>Model</label><select id={`${id}-m`} name="model" className="pi" value={slug} onChange={(e) => setSlug(e.target.value)}><option value="">Choose the model</option>{models.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select>
      <label className="pl" htmlFor={`${id}-s`}>Storage</label><select key={slug} id={`${id}-s`} name="storage" className="pi" disabled={!m}>{sizes.map((x) => <option key={x}>{x}</option>)}</select>
      <label className="pl" htmlFor={`${id}-c`}>Condition</label><select id={`${id}-c`} name="condition" className="pi" defaultValue="good">{conditions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
      <label className="pl" htmlFor={`${id}-p`}>Price in dollars {m && !m.storages.length ? '(this model has no table price: type one)' : '(leave empty to use the price table)'}</label><input id={`${id}-p`} name="$:unit_cents" className="pi" inputMode="decimal" autoComplete="off" />
    </>
  );
}
