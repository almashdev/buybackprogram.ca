import '@almash/kit/learn/learn.css';
import { GuideBook } from '@almash/kit/learn/ui';
import { requireStaff } from '@/server/staff';
import { learn, LEARN } from '@/features/learn/server';
import { plainClosedLinks } from '@/features/learn/closed-links';

export const metadata = { title: 'Guide' };
export default async function GuidePage({ searchParams }: { searchParams: Promise<{ portal?: string }> }) {
  const staff = await requireStaff(LEARN.guide);
  const { portal } = await searchParams;
  const guides = (await learn.guides(staff.id)).map((g) => ({ ...g, sections: g.sections.map((s) => ({ ...s, html: plainClosedLinks(staff.role, s.html) })) }));
  return <GuideBook guides={guides} portal={portal} base={LEARN.guide} />;
}
