import { PriceWatch } from './PriceWatch';

/** "Tell me when a price goes up", for a list of models with a price (the type pages and /devices). An aside, as the quote tool: a form that is the same on every page is not the page's content. */
export function PriceWatchBox({ devices, conditions }: { devices: Array<{ slug: string; name: string; storages: string[] }>; conditions: Array<{ id: string; label: string }> }) {
  return (
    <aside id="price-alert" aria-labelledby="h-price-alert" className="mb-12 max-w-[45rem] rounded-2xl border border-border bg-card p-6 sm:p-8"><h2 id="h-price-alert" className="font-[var(--font-clash)] text-navy text-2xl font-semibold mb-2">Tell me when a price goes up</h2>
      <p className="text-sm text-grey-text mb-5">Not ready to sell? Pick your device and we email you when we pay more for it.</p>
      <PriceWatch devices={devices.map((m) => ({ model: m.slug, name: m.name, storages: m.storages }))} conditions={conditions} /></aside>
  );
}
