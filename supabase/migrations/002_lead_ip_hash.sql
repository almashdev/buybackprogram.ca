-- ============================================================
-- 002_lead_ip_hash.sql
-- A salted SHA-256 of the visitor's IP (never the address itself), so the
-- site can refuse more than 5 leads per hour from one visitor.
-- ============================================================
alter table public.leads
  add column if not exists ip_hash text check (char_length(ip_hash) <= 64);

create index if not exists idx_leads_ip_hash_created
  on public.leads(ip_hash, created_at desc) where ip_hash is not null;
