import Link from 'next/link';
import type { CSSProperties } from 'react';
import { SiteMenu } from '@almash/kit/site-menu';
import { MENU } from './menu';
import { OfferBar } from './OfferBar';
import { PhoneMenu } from './PhoneMenu';
import { headers } from 'next/headers';
import { breadcrumbs, graph, jsonLdScript, organization, website, type Trail } from '@almash/kit/seo';
import { SITE } from '@/lib/site-seo';
import { phoneDisplay, siteFacts } from '@/server/site';
import { SiteSearch } from '@almash/kit/search/widget';
import { GROUPS } from '@/features/search/items';
import { MotionPauseToggle } from '@almash/kit/motion';
import { FR_FOOTER } from '@/features/i18n/fr';

export function Wordmark({ small }: { small?: boolean }) {
  return (
    // sizes capped in px as well, so the top bar stays inside a phone at 200% text: the two words go to two lines
    <span className="flex min-w-0 items-center gap-[min(.5rem,8px)]">
      <span className={`${small ? 'w-[min(2rem,40px)] h-[min(2rem,40px)]' : 'w-[min(2.25rem,40px)] h-[min(2.25rem,40px)]'} shrink-0 text-[length:min(1.25rem,22px)] bg-amber rounded-lg flex items-center justify-center font-[var(--font-clash)] text-navy font-bold`} aria-hidden="true">B</span>
      <span className={`flex min-w-0 flex-wrap leading-tight font-[var(--font-clash)] ${small ? 'text-[length:min(1rem,20px)]' : 'text-[length:min(1.125rem,19px)]'} tracking-tight max-[359px]:text-[length:min(1rem,17px)]`}><span className="text-white">BuyBack</span> <span className="text-amber">Program</span></span>
    </span>
  );
}

export function Navigation() {
  return (
    <header className="fixed top-0 left-0 right-0 z-40 bg-navy/[0.97] backdrop-blur-[12px] border-b border-amber/15">
      <div className="max-w-[75rem] mx-auto px-[min(.75rem,12px)] sm:px-4 h-[68px] flex items-center justify-between gap-1 xl:gap-6">
        <Link href="/" className="min-w-0"><Wordmark /></Link>
        <div className="flex shrink-0 items-center gap-1 min-[360px]:gap-[min(1rem,16px)]">
          <div className="hidden xl:flex items-center gap-7">
            <div style={{ '--sm-fg': 'rgb(255 255 255 / .7)', '--sm-hover': 'var(--amber)', '--sm-panel-bg': '#0F1B2D', '--sm-panel-fg': '#fff', '--sm-border': 'rgb(255 255 255 / .14)', '--sm-gap': '1rem', '--sm-size': '.875rem' } as CSSProperties}><SiteMenu items={MENU} /></div>
          </div>
          <SiteSearch brand="buyback" groups={GROUPS} order={['models', 'pages', 'help']} placeholder="A model, a page, a question" />
          <Link data-bm="primary" href="/#get-offer" className="hidden xl:inline shrink-0 whitespace-nowrap bg-amber text-navy font-semibold px-5 py-2 rounded-md hover:bg-amber-light transition-colors text-sm btn--sm">Get an offer</Link>
          <PhoneMenu>
            <div className="absolute right-0 top-full mt-3 w-64 max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain bg-navy border border-amber/15 rounded-lg p-4 flex flex-col gap-3">
              <div style={{ '--sm-fg': 'rgb(255 255 255 / .85)', '--sm-hover': 'var(--amber)', '--sm-border': 'rgb(255 255 255 / .14)' } as CSSProperties}><SiteMenu items={MENU} variant="stack" /></div>
              <Link data-bm="primary" href="/#get-offer" className="bg-amber text-navy font-semibold px-5 py-2.5 rounded-md text-sm text-center btn--sm">Get an offer</Link>
            </div>
          </PhoneMenu>
        </div>
      </div>
    </header>
  );
}

/** The seller side's footer. The shop is the buying side and is not linked here (REQ-082, menu.ts BUYER_SIDE; menu.test.ts holds it). */
export async function Footer({ lang = 'en' }: { lang?: 'en' | 'fr' }) {
  const s = await siteFacts(), fr = lang === 'fr';
  const links = fr ? FR_FOOTER.links : [['Devices we buy', '/devices'], ['Broken devices', '/sell-broken'], ['Sell for a business', '/business'], ['How it works', '/how-it-works'], ['About', '/about'], ['FAQ', '/faq'], ['Contact', '/contact'], ['Your account', '/account'], ['Guides', '/guides'], ['Sell or trade in?', '/compare'], ['Blog', '/blog'], ['Careers', '/careers'], ['Events', '/events'], ['Français', '/fr'], ['Privacy policy', '/privacy'], ['Terms of use', '/terms'], ['Cancel a sale', '/cancellation'], ['Notes', '/notes']] as const;
  return (
    <footer id="site-footer" lang={fr ? 'fr-CA' : undefined} className="bg-navy py-10 px-6">
      <div className="max-w-[68.75rem] mx-auto flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <Link href={fr ? '/fr' : '/'}><Wordmark small /></Link>
          <ul className="flex flex-wrap gap-x-5 md:gap-x-6 md:gap-y-2">{links.map(([l, h]) => <li key={h}><Link href={h} className="max-md:inline-flex max-md:items-center max-md:min-h-10 text-white/60 hover:text-amber transition-colors text-sm">{l}</Link></li>)}</ul>
        </div>
        <MotionPauseToggle className="w-fit text-white/60 hover:text-amber underline text-sm" labels={fr ? FR_FOOTER.motion : undefined} />
        <p className="text-white/50 text-sm">{`© ${new Date().getFullYear()} BuyBack Program. ${fr ? FR_FOOTER.line : `Device buyback for ${s.site_area}, and by mail across Canada.`}`}{s.site_phone ? <> <a className="underline" href={`tel:${s.site_phone}`}>{phoneDisplay(s.site_phone)}</a></> : null}</p>
      </div>
    </footer>
  );
}

/** Organization and WebSite on every page, the page's own nodes, and breadcrumbs on inner pages. */
export async function JsonLd({ nodes = [], trail, path }: { nodes?: Array<Record<string, unknown> | null>; trail?: Trail; path?: string }) {
  const s = await siteFacts();
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const g = graph([organization(SITE, { email: s.site_email || undefined, phone: s.site_phone || undefined, description: 'BuyBack Program buys used phones, tablets and laptops in Canada.' }), website(SITE), ...nodes, trail && path ? breadcrumbs(SITE, trail, path) : null]);
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLdScript(g) }} />;
}

export function Crumbs({ trail }: { trail: Trail }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-white/60 mb-4"><ol className="flex flex-wrap items-baseline gap-2">
      {trail.map(([name, href], i) => <li key={name} className="flex items-baseline gap-2">{href ? <Link className="hover:text-amber underline" href={href}>{name}</Link> : <span aria-current="page" className="text-white/90">{name}</span>}{i < trail.length - 1 ? <span aria-hidden="true">/</span> : null}</li>)}
    </ol></nav>
  );
}

/** The shell of an inner public page: nav, a navy header with breadcrumbs and the one h1, the body, every offer (REQ-012), the footer.
 *  `offers` is off on private pages (a person's own sale) and in the shop (the buying side), and "fr" on the French pages. */
export function Page({ title, lead, trail, offers = 'en', children }: { title: string; lead?: string; trail: Trail; offers?: 'en' | 'fr' | false; children: React.ReactNode }) {
  return (
    <>
      <Navigation />
      <main>
        <header className="bg-navy pt-[108px] pb-12 px-6 relative overflow-hidden"><div className="absolute inset-0 grid-texture" aria-hidden="true" />
          <div className="relative max-w-[68.75rem] mx-auto"><Crumbs trail={trail} /><h1 className="font-[var(--font-clash)] text-white text-[clamp(2rem,4vw,3rem)] leading-tight font-semibold">{title}</h1>{lead ? <p className="text-white/70 text-lg mt-3 max-w-2xl">{lead}</p> : null}</div>
        </header>
        <div className="max-w-[71.75rem] mx-auto px-6 py-12">{children}</div>
      </main>
      {offers ? <OfferBar lang={offers} /> : null}
      <Footer lang={offers === 'fr' ? 'fr' : 'en'} />
    </>
  );
}
