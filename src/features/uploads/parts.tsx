'use client';
import { useLayoutEffect, type ComponentProps } from 'react';
import { useRouter } from 'next/navigation';
import { guestKey } from '@almash/kit/uploads';
import { MultiPhoto } from '@almash/kit/uploads/picker';
import { ActForm } from '@/features/portal/Act';
import { doorAction, type ActState } from '@/features/portal/actions';
import { box, unsentOf, type Step } from './boxes';

const staffBtn = 'pb pb--ghost';
const siteBtn = 'border border-navy text-navy font-semibold px-5 py-2.5 rounded-lg disabled:opacity-60';
const PICTURES = 'image/*', PAPER = 'image/*,application/pdf';

/** Staff: photos of a sale, of one of its devices or of one check of the device test. They send while the work goes on. */
export function SalePhotos({ saleId, deviceId, item, label, already = 0, max = 40, testId }: { saleId: string; deviceId?: string; item?: string; label: string; already?: number; max?: number; testId: string }) {
  return <MultiPhoto box={box('staff')} group={item ? `check:${saleId}:${deviceId}:${item}` : `sale:${saleId}:${deviceId ?? 'all'}`} sender="file" args={{ kind: 'intake_photo', sale_id: saleId, ...(deviceId ? { device_id: deviceId } : {}), ...(item ? { item } : {}) }}
    alone accept={PICTURES} maxMb={12} already={already} max={max} label={label} buttonClass={staffBtn} testId={testId} />;
}
/** Staff: the label file of a sale, one PDF or picture. */
export function LabelFile({ saleId }: { saleId: string }) {
  return <MultiPhoto box={box('staff')} group={`label:${saleId}`} sender="file" args={{ kind: 'label', sale_id: saleId }} alone accept={PAPER} maxMb={15} max={1} shrink={false} camera={false}
    label="Label file (PDF or image)" chooseLabel="Attach the label file" buttonClass={staffBtn} testId="label-file" />;
}
/** Finance: the receipt of an expense, one photo or PDF. A new one takes the place of the old one. */
export function ReceiptFile({ expenseId, current }: { expenseId: string; /** the receipt it replaces */ current?: string }) {
  return <MultiPhoto box={box('staff')} group={`receipt:${expenseId}:${current ?? 'new'}`} sender="file" args={{ kind: 'receipt', expense_id: expenseId }} alone accept={PAPER} maxMb={15} max={1}
    label="Receipt" chooseLabel="Choose a photo or PDF" buttonClass={staffBtn} testId="receipt-file" />;
}
/** Staff: photos of a device for sale. */
export function ShopPicker({ itemId, already, max }: { itemId: string; already: number; max: number }) {
  return <MultiPhoto box={box('staff')} group={`shop:${itemId}`} sender="shop" args={{ item_id: itemId }} alone accept={PICTURES} maxMb={12} already={already} max={max} label="Add photos" hint={`Up to ${max} in all.`} buttonClass={staffBtn} testId="shop-photos" />;
}

/** The seller's side of a sale, in the account or on its private link. An ID photo is never kept on the device. */
export function SellerFiles({ saleId, token, kind, already = 0 }: { saleId: string; token?: string; kind: 'id_front' | 'id_back' | 'device_photo'; already?: number }) {
  const router = useRouter();
  const b = box(token ? 'link' : 'seller'), id = kind !== 'device_photo';
  useLayoutEffect(() => { if (!token) return; void b.setUser(guestKey('bb')); return b.onSaved(() => router.refresh()); }, [b, token, router]);
  return <MultiPhoto box={b} group={`sale:${saleId}:${kind}`} sender="file" args={{ kind, ...(token ? { token } : { id: saleId }) }} alone keep={!id} accept={id ? PAPER : PICTURES} maxMb={id ? 15 : 12} already={already} max={id ? 1 : 20}
    label={id ? `The ${kind === 'id_back' ? 'back' : 'front'} of your ID` : 'Photos of the device'} hint={id ? 'A photo or a PDF. It is never kept on this phone.' : 'Pick as many as you like. They send while you carry on.'} chooseLabel={id ? 'Choose a photo' : undefined} buttonClass={siteBtn} testId={id ? 'id-photo' : 'device-photos'} />;
}

const LATER = 'Saves by itself when your photos arrive. You can carry on.';
/** A staff step that needs its photos: with some still on their way it waits for them, and the person does not. */
export function StepForm({ waits, title, href, ...form }: ComponentProps<typeof ActForm> & { /** the photos it waits for: how their groups start */ waits: string[]; /** what the tray calls it: a number, never a name */ title: string; href: string }) {
  const b = box('staff');
  const run = async (s: ActState, f: FormData): Promise<ActState> => {
    if (!unsentOf(b, waits)) return doorAction(s, f);
    const fields = Object.fromEntries([...f].flatMap(([k, v]) => (typeof v === 'string' && !k.startsWith('_') && !k.startsWith('$ACTION') ? [[k, v]] : [])));
    return b.finishWhenSent({ group: `step:${form.name}:${Object.values(form.hidden ?? {})[0] ?? ''}`, kind: 'step', args: { name: form.name, fields, waits } satisfies Step, label: title, href })
      ? { ok: true, message: LATER } : { ok: false, message: b.words.signIn };
  };
  return <ActForm {...form} run={run} />;
}
