-- =============================================================================
-- Supabase Schema for Udhar Recovery System + Kherwal Bazaar Online Merge
-- Run in Supabase SQL Editor if any online tables do not exist yet.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.amount_value (
  id BIGSERIAL PRIMARY KEY,
  amount NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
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

CREATE TABLE IF NOT EXISTS public.online_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  color TEXT DEFAULT 'bg-indigo-500',
  image TEXT DEFAULT '',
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
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  khata_customer_id TEXT,
  order_count INTEGER NOT NULL DEFAULT 0,
  total_spent NUMERIC NOT NULL DEFAULT 0,
  last_order_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Commerce tables compatible with Kherwal Bazaar Online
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
  refund_policy JSONB NOT NULL DEFAULT '{}'::jsonb,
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
