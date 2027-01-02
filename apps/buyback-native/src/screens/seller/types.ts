// The shapes the seller endpoints return (server: src/features/mobile/modules/seller-shape.ts). Plain data.
export interface Cta { label: string; to: string }
export interface Method { id: string; label: string; detail_label: string | null }
export interface Me { name: string | null; first_name: string; email: string; has_password: boolean; terms_due: boolean; unread: number }
export interface HomeVM { title: string; terms_due: boolean; unread_note: string | null; waiting_note: string | null; id_note: string | null; start?: { heading: string; text: string; steps: Array<{ title: string; text: string }> } | null; sales: Array<{ id: string; title: string; amount: string; status: string; meta: string }>; requests: Array<{ token: string; text: string }>; codes: string[] | null; paid_line: string; watches: Array<{ id: string; device: string; text: string; to: string }>; checks?: Array<{ key: string; blocking: boolean; text: string }> }
export interface UpdatesVM { intro: string; empty: string; rows: Array<{ id: string; title: string; body: string; when: string; fresh: boolean; urgent: boolean; link: Cta | null }> }
export interface RewardsVM { lead: string; tier: string; summary: string; next: string | null; tiers: Array<{ label: string; text: string }>; codes: string[]; no_codes: string; birthday: string | null; months: Array<{ value: string; label: string }> }
export interface ProfileVM { name?: string; email: string; phone: string; payout_method: string; payout_detail: string; methods: Method[]; show_bank: boolean; bank_line: string | null; has_bank: boolean; has_password: boolean }
export interface ResultVM { label: string; word: string; tone: 'ok' | 'bad' | 'quiet' | 'ink'; reason: string | null; photos: string[] }
export interface ResultSet { loud: ResultVM[]; sections: Array<{ section: string; rows: ResultVM[] }>; count: number }
export interface TestVM { n: number; heading: string; intro: string | null; differs: string | null; accessory: string | null; results: ResultSet | null; open: null | { token: string; to: string; qr: string[]; text: string; progress: string | null }; start: null | { n: number; label: string; quiet: boolean; text: string | null } }
export type PriceLine = { name: string; detail: string; amount: string };
export interface GoVM { label: string; to: string; kind: 'page' | 'pdf' | 'web' }
export interface TodoVM { text: string; link: GoVM | null }
export interface NowVM { title: string; you: TodoVM[]; we: string | null; by: string | null; bad: boolean; track: null | { text: string; link: GoVM | null }; cta: Cta | null }
export interface Saved { name: string | null; address: { line1?: string | null; city?: string | null; province?: string | null; postal?: string | null } | null; payout_method: string | null; payout_detail: string | null }
export interface SaleVM {
  id: string; code: string; token: string; status: string; heading: string; intro: string; steps: Array<{ label: string; on: boolean; now: boolean }> | null;
  now: NowVM; ready: null | { intro: string; steps: Array<{ key: string; title: string; done: boolean; lines: TodoVM[] }>; note: string; photo_text: string; photos: string[] };
  accept: null | { saved?: Saved | null; amount: string; detail: string; rows: PriceLine[]; note: string; heading: string; bulk: boolean; company: string | null; methods: Method[]; route: string | null; dropoff: boolean; email: string | null; bill_title: string; bill_text: string; declares: string[]; can_decline: boolean; button: string };
  again?: null | { heading: string; why: string; note: string; saved: Saved | null; bulk: boolean; company: string | null; bill_title: string; bill_text: string; declares: string[]; button: string }; replaced?: Array<{ id: string; text: string }>;
  final: null | { heading: string; intro: string; found: string; lines: string[]; rows: PriceLine[]; price: string; price_change_title: string; price_change_text: string | null; declare: string; return_note: string; can_act: boolean; inspection_photos: string[]; tests_note: string | null; sign_button: string };
  signed_line: string | null; tip: null | { thanks: string } | { intro: string; options: Array<{ label: string; cents: number }>; max: string; max_cents: number };
  price_signed: string | null; tests: TestVM[]; id_card: null | { heading: string; reason: string | null; text: string; side?: 'id_front' | 'id_back' }; id_wait: string | null;
  messages: null | { empty: string | null; list: Array<{ id: string; mine: boolean; who: string; body: string }>; can_send: boolean };
  can_upload: boolean; can_cancel: boolean;
}
export interface SlipVM { heading: string; lead: string; code: string; width: number; bars: Array<[number, number]>; rows: Array<[string, string]>; checklist: string }
export interface ReviewVM { title: string; lead: string; done: string; placeholder: string }
export interface RequestVM { sale_token: string | null; list: null | { heading: string; rows: PriceLine[]; total: string | null; note: string }; title: string; now: NowVM; rows: Array<[string, string]>; accept: null | { heading: string; text: string; button: string }; help: string; email: string | null }
export interface SavedQuoteVM { title: string; headline: string; text: string; cta: Cta }
export interface PartnerVM { title: string; paused: string | null; agree?: string; end?: { title: string; text: string; button: string; confirm: string } | null;
  terms?: { heading: string; sign: { body: string; sha256: string; why: string } | null; copies: Array<{ label: string; line: string; url: string }> } | null; link: string; link_text: string; stats: Array<[string, string]>; statements?: Array<{ title: string; text: string; pdf: string; rows: Array<{ left: string; right: string }> }>; earnings: Array<{ left: string; right: string }>; empty: string }
export interface LinkVM { valid: boolean; purpose: 'sign_in' | 'reset' | 'set_password'; title: string; button: string; text: string | null; bad: string }
