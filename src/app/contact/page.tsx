import Link from 'next/link';
import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { JsonLd, Page } from '@/components/Chrome';
import { LeadForm } from '@/features/forms/LeadForm';
import { SalesPeople } from '@/features/staff-pages/SalesPeople';
import { SITE } from '@/lib/site-seo';
import { phoneDisplay, siteFacts } from '@/server/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = pageMeta(SITE, { title: 'Contact BuyBack Program', rawTitle: true, path: '/contact',
  description: 'Questions about a quote, an offer, shipping your device or a payment? Send BuyBack Program a message and a person on the team replies to you.' }) as Metadata;

export default async function Contact() {
  const s = await siteFacts();
  const trail = [['Home', '/'], ['Contact']] as const;
  return (
    <Page title="Contact us" lead={`Send us a message and we reply ${s.reply_time_text} during business hours.`} trail={trail}>
      <div className="grid lg:grid-cols-[320px_1fr] gap-10">
        <div>
          <ul className="space-y-3 text-grey-text">
            {s.site_email ? <li>Email: <a className="underline text-navy" href={`mailto:${s.site_email}`}>{s.site_email}</a></li> : null}
            {s.site_phone ? <li>Phone: <a className="underline text-navy" href={`tel:${s.site_phone}`}>{phoneDisplay(s.site_phone)}</a></li> : null}
            {s.site_whatsapp ? <li><a className="underline text-navy" href={`https://wa.me/${s.site_whatsapp}`} rel="noopener">WhatsApp us</a></li> : null}
          </ul>
          <p className="text-grey-text mt-6">Selling {s.bulk_threshold} or more devices? Use the <Link className="underline text-navy" href="/business">business form</Link> for one bulk offer. Many answers are in the <Link className="underline text-navy" href="/faq">FAQ</Link>.</p>
        </div>
        <div className="bg-secondary rounded-2xl border border-border p-6 sm:p-8"><LeadForm kind="contact" /></div>
      </div>
      <SalesPeople />
      <JsonLd trail={trail} path="/contact" />
    </Page>
  );
}
