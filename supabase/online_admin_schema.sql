-- =============================================================================
-- Kherwal Bazaar Online + Udhar Recovery System Admin
-- Complete PostgreSQL Schema, RLS Policies, Seed Data & Realtime Setup
-- Paste into Supabase SQL Editor -> Run (safe & idempotent for new or existing DB)
-- =============================================================================

-- 1. Online Store Tables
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
  blocked BOOLEAN NOT NULL DEFAULT false,
  blocked_at TIMESTAMPTZ,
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

CREATE TABLE IF NOT EXISTS public.online_auth_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  phone_otp_enabled BOOLEAN NOT NULL DEFAULT true,
  google_signin_enabled BOOLEAN NOT NULL DEFAULT true,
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

-- 2. Udhar Recovery System Admin Tables (Customers, Inventory, POS, Suppliers, Cashbook, Settings)
CREATE TABLE IF NOT EXISTS public.shop_customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT DEFAULT '',
  collection_type TEXT DEFAULT '',
  frequency TEXT,
  num_installments INTEGER,
  start_date TEXT DEFAULT '',
  payment_method TEXT DEFAULT '',
  penalty_option TEXT DEFAULT '',
  total_amount NUMERIC NOT NULL DEFAULT 0,
  reminder_date TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shop_customer_transactions (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES public.shop_customers(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL DEFAULT '',
  amount NUMERIC NOT NULL DEFAULT 0,
  date TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'gave',
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.shop_products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  origin TEXT,
  barcode TEXT,
  qr_code TEXT,
  category TEXT,
  brand TEXT,
  unit TEXT,
  hsn TEXT,
  mrp NUMERIC NOT NULL DEFAULT 0,
  cost NUMERIC,
  sale NUMERIC,
  tax NUMERIC,
  profit_margin NUMERIC,
  discount NUMERIC,
  stock NUMERIC,
  reorder_level NUMERIC,
  stock_location TEXT,
  description TEXT,
  supplier TEXT,
  rack TEXT,
  warranty TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  track_stock BOOLEAN NOT NULL DEFAULT true,
  created_at BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shop_product_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.shop_sales (
  id TEXT PRIMARY KEY,
  product_name TEXT NOT NULL DEFAULT '',
  mrp NUMERIC NOT NULL DEFAULT 0,
  sale_price NUMERIC,
  quantity NUMERIC NOT NULL DEFAULT 1,
  sale NUMERIC NOT NULL DEFAULT 0,
  date TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL DEFAULT 0,
  note TEXT,
  payment_method TEXT,
  invoice_no TEXT,
  customer_id TEXT,
  customer_name TEXT,
  sale_type TEXT,
  source TEXT,
  order_id TEXT
);

CREATE TABLE IF NOT EXISTS public.shop_suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT DEFAULT '',
  collection_type TEXT DEFAULT 'General',
  total_amount NUMERIC NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shop_supplier_transactions (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES public.shop_suppliers(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL DEFAULT '',
  amount NUMERIC NOT NULL DEFAULT 0,
  date TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'purchase',
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.shop_supplier_products (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES public.shop_suppliers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  purchase NUMERIC NOT NULL DEFAULT 0,
  barcode TEXT DEFAULT '',
  mrp NUMERIC NOT NULL DEFAULT 0,
  sale NUMERIC NOT NULL DEFAULT 0,
  size TEXT DEFAULT '',
  quantity NUMERIC NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.shop_cashbook (
  id TEXT PRIMARY KEY,
  amount NUMERIC NOT NULL DEFAULT 0,
  category TEXT DEFAULT '',
  mode TEXT DEFAULT 'cash',
  remark TEXT DEFAULT '',
  date TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'in',
  bill_id TEXT,
  source TEXT,
  order_id TEXT,
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.shop_reminders (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  due_amount NUMERIC NOT NULL DEFAULT 0,
  reminder_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.shop_pending_bills (
  id TEXT PRIMARY KEY,
  name TEXT DEFAULT '',
  mobile TEXT DEFAULT '',
  address TEXT DEFAULT '',
  is_saved BOOLEAN NOT NULL DEFAULT false,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  title TEXT DEFAULT 'Bill 1',
  customer JSONB,
  invoice_no TEXT,
  payment_mode TEXT DEFAULT 'Cash',
  cgst_amount NUMERIC NOT NULL DEFAULT 0,
  received NUMERIC NOT NULL DEFAULT 0,
  received_touched BOOLEAN NOT NULL DEFAULT false,
  updated_at BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING',
  completed_at BIGINT
);

CREATE TABLE IF NOT EXISTS public.shop_completed_bills (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'COMPLETED',
  invoice_no TEXT,
  started_at BIGINT,
  completed_at BIGINT
);

CREATE TABLE IF NOT EXISTS public.shop_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  shop JSONB NOT NULL DEFAULT '{}'::jsonb,
  billing JSONB NOT NULL DEFAULT '{}'::jsonb,
  reminders JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at BIGINT
);

-- 3. Safe Column Migrations (for existing tables)
ALTER TABLE public.online_customers ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.online_customers ADD COLUMN IF NOT EXISTS wallet_transactions JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.online_customers ADD COLUMN IF NOT EXISTS blocked BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.online_customers ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS wallet_used INTEGER NOT NULL DEFAULT 0;

-- 4. Indexes
CREATE INDEX IF NOT EXISTS idx_online_products_category ON public.online_products (category);
CREATE INDEX IF NOT EXISTS idx_online_customers_email ON public.online_customers (email);
CREATE INDEX IF NOT EXISTS idx_online_customers_uid ON public.online_customers (uid);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (order_status, payment_status);
CREATE INDEX IF NOT EXISTS idx_tx_order_id ON public.payment_transactions (order_id);
CREATE INDEX IF NOT EXISTS idx_refund_order_id ON public.refund_records (order_id);

CREATE INDEX IF NOT EXISTS idx_shop_cust_tx_customer_id ON public.shop_customer_transactions (customer_id);
CREATE INDEX IF NOT EXISTS idx_shop_cust_tx_created_at ON public.shop_customer_transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_products_name ON public.shop_products (name);
CREATE INDEX IF NOT EXISTS idx_shop_sales_created_at ON public.shop_sales (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_sales_date ON public.shop_sales (date);
CREATE INDEX IF NOT EXISTS idx_shop_sup_tx_supplier_id ON public.shop_supplier_transactions (supplier_id);
CREATE INDEX IF NOT EXISTS idx_shop_sup_prod_supplier_id ON public.shop_supplier_products (supplier_id);
CREATE INDEX IF NOT EXISTS idx_shop_cashbook_created_at ON public.shop_cashbook (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_reminders_customer_id ON public.shop_reminders (customer_id);
CREATE INDEX IF NOT EXISTS idx_shop_pending_bills_status ON public.shop_pending_bills (status, updated_at DESC);

-- 5. Default Settings Seed (for fresh Supabase project)
INSERT INTO public.payment_charge_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.online_auth_settings (id, phone_otp_enabled, google_signin_enabled)
VALUES ('default', true, true)
ON CONFLICT (id) DO NOTHING;

-- 6. Schema & Table Grants
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 7. Row Level Security (RLS) Policies
ALTER TABLE public.amount_value ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_gallery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_charge_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.online_auth_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_customer_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_supplier_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_supplier_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_cashbook ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_pending_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_completed_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow full access" ON public.amount_value;
CREATE POLICY "Allow full access" ON public.amount_value FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_categories;
CREATE POLICY "Allow full access" ON public.online_categories FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_products;
CREATE POLICY "Allow full access" ON public.online_products FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_gallery;
CREATE POLICY "Allow full access" ON public.online_gallery FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_customers;
DROP POLICY IF EXISTS "online_customers_select_policy" ON public.online_customers;
DROP POLICY IF EXISTS "online_customers_insert_policy" ON public.online_customers;
DROP POLICY IF EXISTS "online_customers_update_policy" ON public.online_customers;
DROP POLICY IF EXISTS "online_customers_delete_policy" ON public.online_customers;
CREATE POLICY "online_customers_select_policy" ON public.online_customers FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "online_customers_insert_policy" ON public.online_customers FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "online_customers_update_policy" ON public.online_customers FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "online_customers_delete_policy" ON public.online_customers FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Allow full access" ON public.payment_charge_settings;
CREATE POLICY "Allow full access" ON public.payment_charge_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.online_auth_settings;
CREATE POLICY "Allow full access" ON public.online_auth_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.orders;
CREATE POLICY "Allow full access" ON public.orders FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.payment_transactions;
CREATE POLICY "Allow full access" ON public.payment_transactions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.refund_records;
CREATE POLICY "Allow full access" ON public.refund_records FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_customers;
CREATE POLICY "Allow full access" ON public.shop_customers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_customer_transactions;
CREATE POLICY "Allow full access" ON public.shop_customer_transactions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_products;
CREATE POLICY "Allow full access" ON public.shop_products FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_product_categories;
CREATE POLICY "Allow full access" ON public.shop_product_categories FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_sales;
CREATE POLICY "Allow full access" ON public.shop_sales FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_suppliers;
CREATE POLICY "Allow full access" ON public.shop_suppliers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_supplier_transactions;
CREATE POLICY "Allow full access" ON public.shop_supplier_transactions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_supplier_products;
CREATE POLICY "Allow full access" ON public.shop_supplier_products FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_cashbook;
CREATE POLICY "Allow full access" ON public.shop_cashbook FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_reminders;
CREATE POLICY "Allow full access" ON public.shop_reminders FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_pending_bills;
CREATE POLICY "Allow full access" ON public.shop_pending_bills FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_completed_bills;
CREATE POLICY "Allow full access" ON public.shop_completed_bills FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access" ON public.shop_settings;
CREATE POLICY "Allow full access" ON public.shop_settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- 8. Supabase Realtime Publication
DO $$
DECLARE
  tbl TEXT;
  rt_tables TEXT[] := ARRAY[
    'online_categories',
    'online_products',
    'online_gallery',
    'online_customers',
    'online_social_links',
    'payment_charge_settings',
    'online_auth_settings',
    'orders',
    'payment_transactions',
    'refund_records',
    'shop_customers',
    'shop_customer_transactions',
    'shop_products',
    'shop_product_categories',
    'shop_sales',
    'shop_suppliers',
    'shop_supplier_transactions',
    'shop_supplier_products',
    'shop_cashbook',
    'shop_reminders',
    'shop_pending_bills',
    'shop_completed_bills',
    'shop_settings'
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

-- 9. Admin Panel Login Users & Credential Verification RPCs
-- Default Admin ID: admin@kherwalbazaar.com (username: admin), Password: 54557735
CREATE TABLE IF NOT EXISTS public.admin_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'admin',
  is_active BOOLEAN NOT NULL DEFAULT true,
  user_id UUID,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS password_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_admin_users_email_lower ON public.admin_users (lower(email));
CREATE INDEX IF NOT EXISTS idx_admin_users_username_lower ON public.admin_users (lower(username));

INSERT INTO public.admin_users (id, email, username, password_hash, role, is_active)
VALUES (
  'admin-default',
  'admin@kherwalbazaar.com',
  'admin',
  encode(sha256(convert_to('54557735', 'UTF8')), 'hex'),
  'admin',
  true
)
ON CONFLICT (email) DO UPDATE SET
  username = COALESCE(NULLIF(public.admin_users.username, ''), EXCLUDED.username),
  password_hash = COALESCE(NULLIF(public.admin_users.password_hash, ''), EXCLUDED.password_hash),
  role = 'admin',
  is_active = true,
  updated_at = now();

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_users FROM PUBLIC, anon;
GRANT SELECT ON public.admin_users TO authenticated;

DROP POLICY IF EXISTS "Admins can read their own admin user row" ON public.admin_users;
CREATE POLICY "Admins can read their own admin user row"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (
    role = 'admin'
    AND (
      user_id = auth.uid()
      OR (
        user_id IS NULL
        AND lower(email) = lower(auth.jwt() ->> 'email')
      )
    )
  );

CREATE OR REPLACE FUNCTION public.verify_admin_login(
  p_identifier TEXT,
  p_password TEXT
)
RETURNS TABLE (
  ok BOOLEAN,
  id TEXT,
  email TEXT,
  username TEXT,
  role TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  clean_identifier TEXT := lower(regexp_replace(coalesce(p_identifier, ''), '\s+', '', 'g'));
  clean_password TEXT := trim(coalesce(p_password, ''));
  hashed_input TEXT;
  matched RECORD;
BEGIN
  IF clean_identifier = '' OR clean_password = '' THEN
    RETURN QUERY SELECT false, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  hashed_input := encode(sha256(convert_to(clean_password, 'UTF8')), 'hex');

  SELECT a.id, a.email, a.username, a.role, a.password_hash
  INTO matched
  FROM public.admin_users a
  WHERE a.is_active = true
    AND a.role = 'admin'
    AND (
      lower(a.email) = clean_identifier
      OR lower(a.username) = clean_identifier
    )
  LIMIT 1;

  IF NOT FOUND OR matched.password_hash IS NULL OR matched.password_hash <> hashed_input THEN
    RETURN QUERY SELECT false, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  UPDATE public.admin_users
  SET last_login_at = now(),
      updated_at = now()
  WHERE public.admin_users.id = matched.id;

  RETURN QUERY SELECT true, matched.id, matched.email, matched.username, matched.role;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_admin_login(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_admin_login(TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.change_admin_password(
  p_email TEXT,
  p_current_password TEXT,
  p_new_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  clean_email TEXT := lower(trim(coalesce(p_email, '')));
  clean_current TEXT := trim(coalesce(p_current_password, ''));
  clean_new TEXT := trim(coalesce(p_new_password, ''));
  current_hash TEXT;
  new_hash TEXT;
  updated_id TEXT;
BEGIN
  IF clean_email = '' OR clean_current = '' OR length(clean_new) < 6 THEN
    RETURN false;
  END IF;

  current_hash := encode(sha256(convert_to(clean_current, 'UTF8')), 'hex');
  new_hash := encode(sha256(convert_to(clean_new, 'UTF8')), 'hex');

  UPDATE public.admin_users
  SET password_hash = new_hash,
      updated_at = now()
  WHERE lower(email) = clean_email
    AND is_active = true
    AND role = 'admin'
    AND password_hash = current_hash
  RETURNING id INTO updated_id;

  RETURN updated_id IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.change_admin_password(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.change_admin_password(TEXT, TEXT, TEXT) TO anon, authenticated;


-- =============================================================================
-- 10. Online Coupon Management & Atomic Redemption History
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.online_coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  discount_type TEXT NOT NULL DEFAULT 'PERCENT' CHECK (discount_type IN ('PERCENT', 'FLAT')),
  discount_value NUMERIC NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  min_order_amount NUMERIC NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount_amount NUMERIC CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0),
  start_date TEXT,
  expiry_date TEXT,
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit >= 1),
  per_customer_limit INTEGER NOT NULL DEFAULT 1 CHECK (per_customer_limit >= 1),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.online_coupon_redemptions (
  id TEXT PRIMARY KEY,
  coupon_id TEXT NOT NULL REFERENCES public.online_coupons(id) ON DELETE CASCADE,
  coupon_code TEXT NOT NULL,
  order_id TEXT NOT NULL,
  customer_key TEXT NOT NULL DEFAULT '',
  customer_uid TEXT NOT NULL DEFAULT '',
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  discount_amount NUMERIC NOT NULL DEFAULT 0,
  order_total NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'APPLIED' CHECK (status IN ('APPLIED', 'CANCELLED')),
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  released_at TIMESTAMPTZ,
  UNIQUE (coupon_id, order_id)
);

REVOKE ALL ON public.online_coupons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.online_coupons TO anon, authenticated;
ALTER TABLE public.online_coupons ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "online_coupons_public_select" ON public.online_coupons;
CREATE POLICY "online_coupons_public_select"
  ON public.online_coupons
  FOR SELECT
  TO anon, authenticated
  USING (true);

REVOKE ALL ON public.online_coupon_redemptions FROM PUBLIC, anon, authenticated;
ALTER TABLE public.online_coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 11. Online Store Social Media & App Links
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.online_social_links (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL DEFAULT 'custom',
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  icon_type TEXT NOT NULL DEFAULT 'preset' CHECK (icon_type IN ('preset', 'image')),
  icon_url TEXT NOT NULL DEFAULT '',
  tooltip TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'all' CHECK (visibility IN ('all', 'website', 'apk')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_online_social_links_sort_order
  ON public.online_social_links (sort_order ASC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.online_social_links TO anon, authenticated;
ALTER TABLE public.online_social_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow full access" ON public.online_social_links;
CREATE POLICY "Allow full access"
  ON public.online_social_links
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

INSERT INTO public.online_social_links (
  id, platform, name, url, icon_type, icon_url, tooltip, visibility, is_active, sort_order
)
VALUES
  (
    'social-whatsapp-default',
    'whatsapp',
    'WhatsApp',
    'https://wa.me/919583252256?text=Hello%20KHERWAL%20BAZAAR%2C%20I%20need%20assistance.',
    'preset',
    '',
    'Chat with us on WhatsApp',
    'all',
    true,
    0
  ),
  (
    'social-website-default',
    'website',
    'Website',
    'https://kherwalbazaar.in',
    'preset',
    '',
    'Open Kherwal Bazaar Website',
    'all',
    true,
    1
  ),
  (
    'social-playstore-default',
    'playstore',
    'Google Play',
    'https://play.google.com/store/apps/details?id=com.kherwalbazaar.app',
    'preset',
    '',
    'Get Kherwal Bazaar on Google Play',
    'all',
    true,
    2
  ),
  (
    'social-youtube-default',
    'youtube',
    'YouTube',
    'https://www.youtube.com/@kherwalbazaar',
    'preset',
    '',
    'Visit our official YouTube channel',
    'all',
    true,
    3
  ),
  (
    'social-instagram-default',
    'instagram',
    'Instagram',
    'https://www.instagram.com/kherwalbazaar/',
    'preset',
    '',
    'Follow us on Instagram',
    'all',
    true,
    4
  ),
  (
    'social-facebook-default',
    'facebook',
    'Facebook',
    'https://www.facebook.com/kherwalbazaar/',
    'preset',
    '',
    'Follow us on Facebook',
    'all',
    true,
    5
  )
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'online_social_links'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.online_social_links;
    END IF;
  END IF;
END $$;
