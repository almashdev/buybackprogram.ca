'use client';
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import { PersonalPageEditor } from '@almash/kit/personal-page';
import type { PageItem } from '@almash/kit/personal-page/model';
import { PlanPicker } from '@almash/kit/plans';
import type { PlanData } from '@almash/kit/plans/model';
import { myPageAction, type PageState } from '@/server/actions/staff-pages';
import { ITEMS_TITLE, lastDayPlan, PRO_NOTE, WORDS, type MyPage } from './model';

const START: PageState = { ok: true, message: '' };

/** The kit's editor. Its forms are sent from here, so a refused save keeps what was typed, and a kept one is drawn again from what
 *  was saved. The answer stands at the top of the editor: it is brought into view. */
export function MyPageEditor({ me, origin, choices, cname, photo }: { me: MyPage; origin: string; choices: PageItem[]; cname: string; photo: string | null }) {
  const [s, run, busy] = useActionState(myPageAction, START);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (s.message) box.current?.querySelector('.akpp-note')?.scrollIntoView({ block: 'center' }); }, [s]);
  const send = (e: FormEvent<HTMLDivElement>) => { e.preventDefault(); const data = new FormData(e.target as HTMLFormElement); if (!busy) startTransition(() => run(data)); };
  return (
    <div ref={box} key={s.at ?? 0} className="bb-pages" aria-busy={busy} onSubmit={send}>
      {photo ? <div className="bb-photo">
        {/* eslint-disable-next-line @next/next/no-img-element -- the person's own photo, served by this site after a check */}
        <img src={photo} alt="Your photo now" width={64} height={64} />
        <form action={run}><input type="hidden" name="do" value="photo_off" /><button className="pb pb--ghost">Remove the photo</button></form>
      </div> : null}
      <PersonalPageEditor mine={me.mine} origin={origin} name={me.name} choices={choices} itemsTitle={ITEMS_TITLE} action={run} cnameTarget={cname} upgradeHref="#plan" message={s.message ? { ok: s.ok, text: s.message } : null} />
    </div>
  );
}

/** Free and Pro side by side. Nothing is sold here, so no card has a button. */
export function MyPlan({ plan }: { plan: PlanData }) {
  return <div className="bb-pages">{plan.subscription ? null : <p className="pm" style={{ marginBottom: '1rem' }}>{PRO_NOTE}</p>}<PlanPicker d={lastDayPlan(plan)} action={() => undefined} words={WORDS} /></div>;
}
