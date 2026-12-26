'use client';
import { useEffect } from 'react';
import { forgetUnsent, LeadsSetup } from '@almash/kit/leads/capture';

const onlyNeeded = () => { try { return localStorage.getItem('bb_consent') === 'essential'; } catch { return false; } };
/** Once, around every public page: a form with a CaptureForm in it keeps the contact of a person who leaves before sending. Not for a
 *  visitor who chose only what is needed: what they typed before that choice is deleted. */
export function UnsentForms() {
  useEffect(() => {
    const chose = () => { if (onlyNeeded()) forgetUnsent(); };
    window.addEventListener('almash:consent', chose);
    return () => window.removeEventListener('almash:consent', chose);
  }, []);
  return <LeadsSetup brand="BuyBack Program" endpoint="/api/lead/typed" allowed={() => !onlyNeeded()} />;
}
