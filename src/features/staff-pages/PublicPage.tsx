'use client';
import { useActionState } from 'react';
import { PersonalPage } from '@almash/kit/personal-page';
import type { PageItem, PersonalPageData } from '@almash/kit/personal-page/model';
import { BotCheck } from '@/features/forms/BotCheck';
import { writeToPage, type WriteState } from '@/server/actions/staff-pages';
import { ITEMS_TITLE } from './model';

const START: WriteState = { sent: false, error: null, values: {}, at: 0 };
/** A Sales person's page with its form. A refused message keeps what was typed. `stamp` is set on an own domain, where this site's bot check cannot run. */
export function PublicPage({ page, items, photo, home, stamp }: { page: PersonalPageData; items: PageItem[]; photo: string | null; home: string; stamp?: string }) {
  const [s, run] = useActionState(writeToPage, START);
  return (
    <div className="bb-pages" data-own-page={stamp ? '' : undefined}>
      <PersonalPage page={page} items={items} photo={photo} brand="BuyBack Program" brandHref={home} itemsTitle={ITEMS_TITLE} action={run} sent={s.sent} error={s.error} values={s.values}>
        <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px' }}><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        {stamp ? <input type="hidden" name="stamp" value={stamp} /> : <BotCheck round={s.at} />}
        <p className="akpp-hint">We use this to answer you. See our <a href={`${home.startsWith('http') ? new URL(home).origin : ''}/privacy`}>privacy policy</a>.</p>
      </PersonalPage>
    </div>
  );
}
