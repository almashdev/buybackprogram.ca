import '@almash/kit/personal-page/personal-page.css';
import '@almash/kit/plans/plans.css';
import '@/features/staff-pages/staff-pages.css';
import { Card, Head } from '@/features/portal/ui';
import { MyPageEditor, MyPlan } from '@/features/staff-pages/MyPage';
import { cnameTarget, pageChoices } from '@/features/staff-pages/model';
import { ORIGIN } from '@/lib/site-seo';
import { catalogue } from '@/server/site';
import { requireSales } from '@/server/staff';
import { myPage, photoFile } from '@/server/staff-pages';

// A person's own public page and its plan (REQ-115, 0109): Sales and Admin.
export default async function MyPageScreen() {
  const staff = await requireSales('/staff/my-page');
  const [me, cat] = await Promise.all([myPage(staff.id), catalogue()]);
  const key = me.mine.page?.photo_key;
  return (
    <>
      <Head title="My page" purpose="Your own page on the site: who you are, the devices you buy with today's prices, and a form. A person who writes or asks for a quote after a visit becomes your lead at once." />
      <Card title="What people see"><MyPageEditor me={me} origin={ORIGIN} choices={pageChoices(cat)} cname={cnameTarget(ORIGIN)} photo={key ? `/staff/my-page/photo?v=${photoFile(key)}` : null} /></Card>
      <div id="plan" style={{ scrollMarginTop: '5rem' }}><Card title="Your plan"><MyPlan plan={me.plan} /></Card></div>
    </>
  );
}
