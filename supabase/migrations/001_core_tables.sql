-- Migration 001: Core Tables

CREATE TABLE IF NOT EXISTS bbp_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid,
  email text NOT NULL,
  name text,
  phone text,
  is_business boolean DEFAULT false,
  company_name text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bbp_pricing_multipliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_type text NOT NULL,
  brand text NOT NULL,
  model text NOT NULL,
  storage_gb integer,
  condition text NOT NULL,
  carrier text,
  base_price_cad numeric NOT NULL,
  active boolean DEFAULT true,
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bbp_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_number text UNIQUE,
  client_id uuid REFERENCES bbp_clients(id),
  client_email text NOT NULL,
  client_name text,
  status text NOT NULL DEFAULT 'submitted',
  is_b2b boolean DEFAULT false,
  company_name text,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bbp_submission_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid REFERENCES bbp_submissions(id),
  device_type text NOT NULL,
  brand text NOT NULL,
  model text NOT NULL,
  storage_gb integer,
  condition text NOT NULL,
  carrier text,
  imei text,
  photo_urls text[],
  auto_quoted_price_cad numeric,
  admin_quoted_price_cad numeric,
  final_price_cad numeric,
  notes text
);

CREATE TABLE IF NOT EXISTS bbp_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid REFERENCES bbp_submissions(id),
  client_email text NOT NULL,
  amount_cad numeric NOT NULL,
  method text NOT NULL,
  paid_at timestamptz,
  notes text
);

CREATE TABLE IF NOT EXISTS bbp_resale_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'manual',
  submission_device_id uuid REFERENCES bbp_submission_devices(id),
  device_type text NOT NULL,
  brand text NOT NULL,
  model text NOT NULL,
  storage_gb integer,
  condition text NOT NULL,
  carrier text,
  color text,
  description text,
  price_cad numeric NOT NULL,
  stripe_price_id text,
  photos text[],
  available boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bbp_resale_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text UNIQUE,
  inventory_id uuid REFERENCES bbp_resale_inventory(id),
  customer_email text NOT NULL,
  customer_name text,
  shipping_address jsonb NOT NULL,
  total_cad numeric NOT NULL,
  stripe_payment_intent_id text,
  stripe_session_id text,
  status text DEFAULT 'paid',
  tracking_number text,
  carrier text,
  shipped_at timestamptz,
  created_at timestamptz DEFAULT now()
);
