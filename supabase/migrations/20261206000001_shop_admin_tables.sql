-- =============================================================================
-- Udhar Recovery System Admin + Shop Operations Tables
-- Adds shop_customers, shop_customer_transactions, shop_products,
-- shop_product_categories, shop_sales, shop_suppliers,
-- shop_supplier_transactions, shop_supplier_products, shop_cashbook,
-- shop_reminders, shop_pending_bills, shop_completed_bills, shop_settings
-- to the shared Kherwal Bazaar Online Supabase database.
-- =============================================================================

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

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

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

DO $$
DECLARE
  tbl TEXT;
  rt_tables TEXT[] := ARRAY[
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
