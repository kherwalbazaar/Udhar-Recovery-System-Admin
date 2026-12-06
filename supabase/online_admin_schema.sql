-- =============================================================================
-- Kherwal Bazaar Online + Udhar Recovery System Admin
-- Complete PostgreSQL Schema, RLS Policies, Seed Data & Realtime Setup
-- Paste into Supabase SQL Editor -> Run (safe & idempotent for new or existing DB)
-- =============================================================================

-- 1. Tables
CREATE TABLE IF NOT EXISTS public.amount_value (
  id BIGSERIAL PRIMARY KEY,
  amount NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.online_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  color TEXT DEFAULT 'bg-indigo-500',
  image TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.online_products (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC NOT NULL DEFAULT 0,
  selling_price NUMERIC,
  category TEXT,
  image TEXT DEFAULT '',
  quantity INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.online_gallery (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.online_customers (
  phone_or_key TEXT PRIMARY KEY,
  uid TEXT,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  email TEXT,
  photo_url TEXT,
  auth_provider TEXT,
  address TEXT DEFAULT '',
  structured_address JSONB,
  saved_addresses JSONB NOT NULL DEFAULT '[]'::jsonb,
  garment_sizes JSONB NOT NULL DEFAULT '{}'::jsonb,
  refund_preference JSONB NOT NULL DEFAULT '{}'::jsonb,
  app_language TEXT NOT NULL DEFAULT 'en',
  notification_prefs JSONB NOT NULL DEFAULT jsonb_build_object(
    'orderUpdates', true,
    'offersAndPromos', true
  ),
  wallet_balance NUMERIC NOT NULL DEFAULT 0,
  wallet_transactions JSONB NOT NULL DEFAULT '[]'::jsonb,
  khata_customer_id TEXT,
  order_count INTEGER NOT NULL DEFAULT 0,
  total_spent NUMERIC NOT NULL DEFAULT 0,
  last_order_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_charge_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  delivery_enabled BOOLEAN NOT NULL DEFAULT true,
  standard_delivery_fee_paise INTEGER NOT NULL DEFAULT 4900,
  free_delivery_threshold_paise INTEGER NOT NULL DEFAULT 99900,
  default_estimated_delivery TEXT NOT NULL DEFAULT '2-4 business days',
  pin_code_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  platform_fee_enabled BOOLEAN NOT NULL DEFAULT true,
  platform_fee_paise INTEGER NOT NULL DEFAULT 500,
  packaging_fee_enabled BOOLEAN NOT NULL DEFAULT true,
  packaging_fee_paise INTEGER NOT NULL DEFAULT 1000,
  cod_enabled BOOLEAN NOT NULL DEFAULT true,
  cod_advance_percentage INTEGER NOT NULL DEFAULT 20,
  cod_min_order_paise INTEGER NOT NULL DEFAULT 0,
  cod_max_order_paise INTEGER NOT NULL DEFAULT 0,
  allow_partial_cod_collection BOOLEAN NOT NULL DEFAULT false,
  prepaid_enabled BOOLEAN NOT NULL DEFAULT true,
  prepaid_advance_percentage INTEGER NOT NULL DEFAULT 100,
  coupons JSONB NOT NULL DEFAULT '[]'::jsonb,
  refund_policy JSONB NOT NULL DEFAULT jsonb_build_object(
    'codAdvanceRefundable', true,
    'fullRefundWindowHours', 24,
    'cancellationFeePercent', 0,
    'policyNote', 'Refundable per store cancellation policy.'
  ),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orders (
  order_id TEXT PRIMARY KEY,
  subtotal INTEGER NOT NULL,
  product_discount INTEGER NOT NULL DEFAULT 0,
  coupon_discount INTEGER NOT NULL DEFAULT 0,
  coupon_code TEXT,
  delivery_charge INTEGER NOT NULL DEFAULT 0,
  platform_fee INTEGER NOT NULL DEFAULT 0,
  packaging_fee INTEGER NOT NULL DEFAULT 0,
  final_total INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_method TEXT NOT NULL,
  payment_gateway_method TEXT,
  advance_percentage INTEGER NOT NULL,
  advance_amount INTEGER NOT NULL,
  wallet_used INTEGER NOT NULL DEFAULT 0,
  advance_payment_status TEXT NOT NULL DEFAULT 'PENDING',
  advance_transaction_id TEXT UNIQUE,
  advance_paid_at TIMESTAMPTZ,
  remaining_cod_amount INTEGER NOT NULL DEFAULT 0,
  cod_collected_amount INTEGER NOT NULL DEFAULT 0,
  cod_collection_method TEXT,
  cod_collected_at TIMESTAMPTZ,
  payment_status TEXT NOT NULL DEFAULT 'PENDING',
  order_status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
  items_snapshot JSONB NOT NULL,
  price_snapshot JSONB NOT NULL,
  address_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  transaction_type TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  gateway_transaction_id TEXT,
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL,
  verified_by TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.refund_records (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  original_transaction_id TEXT,
  refund_amount_paise INTEGER NOT NULL,
  cancellation_fee_paise INTEGER NOT NULL DEFAULT 0,
  refund_transaction_id TEXT NOT NULL,
  status TEXT NOT NULL,
  reason TEXT,
  refunded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Safe Column Migrations (for existing tables)
ALTER TABLE public.online_customers ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.online_customers ADD COLUMN IF NOT EXISTS wallet_transactions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.online_customers ADD COLUMN IF NOT EXISTS blocked BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.online_customers ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS wallet_used INTEGER NOT NULL DEFAULT 0;

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_online_products_category ON public.online_products (category);
CREATE INDEX IF NOT EXISTS idx_online_customers_email ON public.online_customers (email);
CREATE INDEX IF NOT EXISTS idx_online_customers_uid ON public.online_customers (uid);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (order_status, payment_status);
CREATE INDEX IF NOT EXISTS idx_tx_order_id ON public.payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_refund_order_id ON public.refund_records (order_id);

-- 3. Default Settings Seed (for fresh Supabase project)
INSERT INTO public.payment_charge_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 4. Schema & Table Grants
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 5. Row Level Security (RLS) Policies
ALTER TABLE public.amount_value ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_charge_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow full access" ON public.amount_value;
CREATE POLICY "Allow full access" ON public.amount_value FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_categories;
CREATE POLICY "Allow full access" ON public.online_categories FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_products;
CREATE POLICY "Allow full access" ON public.online_products FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_gallery;
CREATE POLICY "Allow full access" ON public.online_gallery FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_customers;
CREATE POLICY "Allow full access" ON public.online_customers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.payment_charge_settings;
CREATE POLICY "Allow full access" ON public.payment_charge_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.orders;
CREATE POLICY "Allow full access" ON public.orders FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.payment_transactions;
CREATE POLICY "Allow full access" ON public.payment_transactions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.refund_records;
CREATE POLICY "Allow full access" ON public.refund_records FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- 6. Supabase Realtime Publication
DO $$
DECLARE
  tbl TEXT;
  rt_tables TEXT[] := ARRAY[
    'online_categories',
    'online_products',
    'online_gallery',
    'online_customers',
    'payment_charge_settings',
    'orders',
    'payment_transactions',
    'refund_records'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY rt_tables LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;
