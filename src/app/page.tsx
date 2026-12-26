import Link from 'next/link';
import type { Metadata } from 'next';
import { BadgeDollarSign, Building2, Hammer, Lock, MapPin, PackageCheck, Smartphone, Zap } from 'lucide-react';
import { faq as faqLd, pageMeta, service } from '@almash/kit/seo';
import { Footer, JsonLd, Navigation } from '@/components/Chrome';
import { Estimator } from '@/features/home/Estimator';
import { HeroMark } from '@/features/home/HeroMark';
import { HeroDevices } from '@/features/home/HeroDevices';
import { businessBenefits, faqs, howItWorks, whyUs } from '@/features/home/content';
import { LeadForm } from '@/features/forms/LeadForm';
import { SITE } from '@/lib/site-seo';
import { rpc } from '@/server/db';
import { catalogue, dollars, phoneDisplay, siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const fr = (await siteFacts()).lang_fr_on ? { 'fr-CA': '/fr' } : undefined;
  return pageMeta(SITE, { title: 'Sell Your Phone, Tablet or Laptop | BuyBack Program', rawTitle: true, path: '/', languages: fr,
    description: 'Get an instant quote for your used iPhone, Android phone, iPad or MacBook. Mail it in or drop it off, and get paid after a quick inspection.' }) as Metadata;
}
const ICONS = [Zap, BadgeDollarSign, Hammer, MapPin, Lock, PackageCheck];
const eyebrow = 'inline-block text-amber-ink text-sm font-semibold tracking-wide uppercase mb-3';
const eyebrowOnNavy = 'inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3';
const h2 = 'font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold';

export default async function Home() {
  const [s, cat, sample] = await Promise.all([siteFacts(), catalogue(), rpc<{ status: string; top_price_cents: number | null; low_price_cents: number | null; model: { name: string; slug: string } | null }>('seo_page', { p_family: 'worth', p_term: 'iphone-15-pro', p_place: null }).catch(() => null)]);
  const qa = faqs(s);
  const stats = [s.stats_devices_bought > 0 ? [s.stats_devices_bought.toLocaleString('en-CA'), 'Devices bought'] : null, s.stats_sellers_paid > 0 ? [s.stats_sellers_paid.toLocaleString('en-CA'), 'Sellers paid'] : null, [`${s.quote_valid_days} days`, 'Quote held']].filter((x): x is string[] => !!x);
  return (
    <>
      <Navigation />
      <main>
        <section id="home" className="bg-navy relative overflow-hidden pt-[68px]">
          <div className="absolute inset-0 grid-texture" aria-hidden="true" /><div className="absolute inset-0 amber-glow-tr" aria-hidden="true" />
          <div className="relative max-w-[68.75rem] mx-auto px-6 py-6 lg:py-20 grid grid-cols-[minmax(0,1fr)] lg:grid-cols-2 gap-5 lg:gap-12 items-center">
            {/* below lg the column is dissolved, so the picture can stand between the headline and the buttons (order) */}
            <div className="flex flex-col gap-7 max-lg:contents">
              <p className="inline-flex items-center gap-2 border border-amber rounded-full px-4 py-1.5 w-fit text-amber text-sm"><span className="w-2 h-2 bg-amber rounded-full animate-pulse-dot" aria-hidden="true" />{s.site_area} and by mail across Canada</p>
              <HeroMark />
              <h1 className="font-[var(--font-clash)] text-white text-[clamp(2.5rem,5vw,3.8rem)] leading-[1.1] tracking-[-0.02em]">Sell your phone.<br /><span className="text-amber">Get paid fast.</span></h1>
              <p className="max-lg:order-2 text-white/70 text-lg max-w-[28.75rem] leading-relaxed">Fast, fair offers on used iPhones, Android phones, iPads and MacBooks. Mail it in or drop it off. No listings, no waiting.</p>
              <div className="max-lg:order-1 flex flex-wrap gap-3 sm:gap-4">
                <Link data-bm="primary" href="#estimator" className="inline-flex items-center gap-2 bg-amber text-navy font-semibold px-6 py-3 rounded-lg hover:bg-amber-light transition-colors"><Smartphone className="w-5 h-5" aria-hidden="true" />Get a quote</Link>
                <Link href="#business-sales" className="inline-flex items-center gap-2 border border-white text-white font-semibold px-6 py-3 rounded-lg hover:bg-white/10 transition-colors"><Building2 className="w-5 h-5" aria-hidden="true" />Selling for a business?</Link>
              </div>
              <dl className="max-lg:order-3 pt-6 border-t border-white/10 flex flex-wrap gap-8">{stats.map(([v, k]) => <div key={k}><dd className="font-[var(--font-clash)] text-amber text-2xl font-semibold">{v}</dd><dt className="text-white/60 text-sm">{k}</dt></div>)}</dl>
            </div>
            <div className="flex justify-start lg:justify-center items-center relative lg:min-h-[22rem]">
              <HeroDevices />
            {sample?.status === 'ok' && sample.top_price_cents && sample.model ? (
              <div className="bbh-sample hidden lg:flex justify-center"><Link href={`/worth/${sample.model.slug}`} className="rounded-[20px] px-4 py-5 flex flex-col items-center text-center gap-1.5 border-2 border-amber/50 bg-white/[0.08]">
                <span className="text-white font-semibold">{sample.model.name}</span>
                <span className="font-[var(--font-clash)] text-amber text-2xl font-bold whitespace-nowrap">up to {dollars(sample.top_price_cents)}</span><span className="text-white/60 text-xs">Current offer from our price table</span></Link></div>
            ) : null}
            </div>
          </div>
        </section>

        <section id="estimator" className="bg-secondary py-20 px-4 sm:px-8"><div className="max-w-[45rem] mx-auto">
          <div className="text-center mb-10"><span className={eyebrow}>Instant quote</span><h2 className={`${h2} mb-4`}>What is your device worth?</h2><p className="text-grey-text max-w-lg mx-auto">Enter your device details and see a real quote in seconds. No commitment.</p></div>
          <Estimator cat={cat} dropoff={s.dropoff_enabled} phoneBox={s.phone_box_on} />
          <ul className="flex flex-wrap justify-center gap-3 mt-8">{[...cat.types.map((t) => [t.plural, `/sell-${t.id}`]), ['Damaged devices', '/devices#conditions'], ['Bulk and business', '/business']].map(([l, h]) => <li key={l}><Link href={h!} className="inline-flex px-4 py-2 rounded-full border border-amber bg-amber/5 text-navy text-sm">{l}</Link></li>)}</ul>
        </div></section>

        <section id="how-it-works" className="bg-card py-20 px-6"><div className="max-w-[68.75rem] mx-auto">
          <div className="mb-10"><span className={eyebrow}>How it works</span><h2 className={h2}>Simple. Fast. Done.</h2></div>
          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">{howItWorks(s).map((st, i) => <li key={st.title} className="border border-border rounded-xl p-6"><span className="text-amber-ink text-xs font-semibold uppercase tracking-wider">Step {String(i + 1).padStart(2, '0')}</span><h3 className="font-[var(--font-clash)] text-navy font-semibold mt-3 mb-2">{st.title}</h3><p className="text-grey-text text-sm leading-relaxed">{st.text}</p></li>)}</ol>
        </div></section>

        <section id="get-offer" className="bg-secondary py-20 px-4 sm:px-8"><div className="max-w-[68.75rem] mx-auto grid lg:grid-cols-[1fr_340px] gap-10">
          <div><span className={eyebrow}>Get an offer</span><h2 className={`${h2} mb-3`}>Send us your device details</h2><p className="text-grey-text mb-8">Prefer to skip the estimator? Tell us what you have and a person replies {s.reply_time_text}.</p>
            <div className="bg-card rounded-2xl border border-border p-6 sm:p-8"><LeadForm kind="sell" dropoff={s.dropoff_enabled} /></div></div>
          <aside className="bg-navy rounded-2xl p-7 text-white h-fit"><h3 className="font-[var(--font-clash)] text-lg font-semibold mb-4">What to expect</h3>
            <ul className="space-y-3 text-sm text-white/80"><li>Reply {s.reply_time_text}</li><li>Paid by {s.payout_methods_text}</li><li>{s.site_area}, or mail it from anywhere in Canada</li></ul>
            <ContactButtons phone={s.site_phone} whatsapp={s.site_whatsapp} /></aside>
        </div></section>

        <section id="business-sales" className="bg-navy py-20 px-4 sm:px-8 relative overflow-hidden"><div className="absolute inset-0 amber-glow-bl" aria-hidden="true" />
          <div className="relative max-w-[68.75rem] mx-auto grid lg:grid-cols-2 gap-10">
            <div className="text-white"><span className={eyebrowOnNavy}>Business sales</span><h2 className="font-[var(--font-clash)] text-3xl md:text-4xl font-semibold mb-4">Selling devices for a business?</h2>
              <p className="text-white/70 mb-6">One quote, one collection and one payment for your whole fleet of phones, tablets or laptops.</p>
              <ul className="space-y-3 text-white/85">{businessBenefits(s).map((b) => <li key={b} className="flex gap-3"><span className="text-amber" aria-hidden="true">+</span>{b}</li>)}</ul>
              <p className="mt-6"><Link className="underline text-amber-light" href="/business">More about selling devices for a business</Link></p></div>
            <div className="bg-card rounded-2xl p-6 sm:p-8"><LeadForm kind="bulk" /></div>
          </div></section>

        <section id="why-us" className="bg-card py-20 px-6"><div className="max-w-[68.75rem] mx-auto">
          <div className="text-center mb-10"><span className={eyebrow}>Why BuyBack Program</span><h2 className={`${h2} mb-4`}>The fast way to sell your device</h2><p className="text-grey-text max-w-lg mx-auto">No listings. No strangers. No waiting weeks for a buyer.</p></div>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">{whyUs(s).map((w, i) => { const Icon = ICONS[i]!; return <li key={w.title} className="border border-border rounded-xl p-6"><Icon className="w-7 h-7 text-amber mb-4" aria-hidden="true" /><h3 className="font-[var(--font-clash)] text-navy font-semibold mb-2">{w.title}</h3><p className="text-grey-text text-sm leading-relaxed">{w.text}</p></li>; })}</ul>
        </div></section>

        <section id="faq" className="bg-secondary py-20 px-6"><div className="max-w-[45rem] mx-auto">
          <div className="text-center mb-10"><span className={eyebrow}>FAQ</span><h2 className={h2}>Common questions</h2></div>
          <div className="divide-y divide-border bg-card rounded-2xl border border-border px-6">{qa.map((f) => <details key={f.question} className="group"><summary className="cursor-pointer list-none font-semibold text-navy flex justify-between gap-4 py-5">{f.question}<span className="text-amber group-open:rotate-45 transition-transform" aria-hidden="true">+</span></summary><p className="text-grey-text text-sm leading-relaxed -mt-2 pb-5 pr-8">{f.answer}</p></details>)}</div>
        </div></section>

        <section className="bg-navy py-20 px-6 relative overflow-hidden"><div className="absolute inset-0 amber-glow-center" aria-hidden="true" /><div className="relative max-w-[50rem] mx-auto text-center">
          <h2 className="font-[var(--font-clash)] text-white text-[clamp(2rem,4vw,3rem)] font-semibold mb-4">Turn your old device into <span className="text-amber">money</span></h2>
          <p className="text-white/70 mb-8 max-w-md mx-auto">Fast offers. Fast payment. No listings, no hassle.</p>
          <Link data-bm="primary" href="#estimator" className="inline-block bg-amber text-navy font-semibold px-8 py-4 rounded-lg hover:bg-amber-light transition-colors text-lg">Get a quote</Link></div></section>

        <section id="contact" className="bg-card py-20 px-4 sm:px-8"><div className="max-w-[68.75rem] mx-auto grid lg:grid-cols-[340px_1fr] gap-10">
          <div><span className={eyebrow}>Contact</span><h2 className={`${h2} mb-4`}>Talk to us</h2>
            <ul className="space-y-3 text-grey-text">{s.site_email ? <li>Email: <a className="underline text-navy" href={`mailto:${s.site_email}`}>{s.site_email}</a></li> : null}{s.site_phone ? <li>Phone: <a className="underline text-navy" href={`tel:${s.site_phone}`}>{phoneDisplay(s.site_phone)}</a></li> : null}<li>{s.site_area}</li></ul>
            <ContactButtons phone={s.site_phone} whatsapp={s.site_whatsapp} dark /></div>
          <div className="bg-secondary rounded-2xl border border-border p-6 sm:p-8"><LeadForm kind="contact" /></div>
        </div></section>
      </main>
      <Footer />
      <JsonLd nodes={[faqLd(qa), service(SITE, { name: 'Used device buyback', path: '/', serviceType: 'Used phone, tablet and laptop buyback', areaServed: ['Canada'], description: 'Instant quotes and fast payment for used phones, tablets and laptops.' })]} />
    </>
  );
}

function ContactButtons({ phone, whatsapp, dark }: { phone: string; whatsapp: string; dark?: boolean }) {
  if (!phone && !whatsapp) return null;
  return (
    <div className="flex flex-wrap gap-3 mt-6">
      {whatsapp ? <a href={`https://wa.me/${whatsapp}`} rel="noopener" className="inline-flex px-4 py-2.5 rounded-lg bg-whatsapp text-navy font-semibold text-sm">WhatsApp us</a> : null}
      {phone ? <a href={`tel:${phone}`} className={`inline-flex px-4 py-2.5 rounded-lg border font-semibold text-sm ${dark ? 'border-navy text-navy' : 'border-white/50 text-white'}`}>Call {phoneDisplay(phone)}</a> : null}
    </div>
  );
}
