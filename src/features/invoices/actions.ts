'use server';
import { revalidatePath } from 'next/cache';
import { refusalMessage } from '@almash/kit/db';
import { ask } from '@/server/staff';
import type { Form, Person } from './doc';

// The invoice form (Editor.tsx). The database checks the role, the lines and the money; a refusal comes back in its own words.
export interface SaveInput { id?: string; lead_id?: string | null; partner_id?: string | null; to_name: string; to_company: string; to_email: string; to_address: string; due_on: string; notes: string;
  lines: Array<{ description: string; quantity: number; unit_cents: number; hst: boolean; item_id: string | null }> }
export async function saveInvoice(p: SaveInput): Promise<{ id: string } | { message: string }> {
  try { const r = await ask<{ id: string }>('staff_do', 'invoice_save', { ...p }); revalidatePath('/staff/invoices', 'layout'); return { id: r.id }; } catch (e) { return { message: refusalMessage(e) }; }
}
export async function findPeople(q: string): Promise<Person[] | string> {
  try { return (await ask<Form>('staff_read', 'invoice_form', { q: String(q).slice(0, 60) })).people; } catch (e) { return refusalMessage(e); }
}
